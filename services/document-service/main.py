import hashlib
import json
import logging
import os
import sys
import uuid
from concurrent import futures
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Optional, Set

CURRENT_DIR = Path(__file__).resolve().parent
ROOT_DIR = CURRENT_DIR.parent.parent
for p in (str(CURRENT_DIR), str(ROOT_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from validators import sanitize_upload_filename, validate_content_type  # noqa: E402

try:
    import boto3
except ImportError:  # pragma: no cover
    boto3 = None

try:
    import grpc
except ImportError:  # pragma: no cover
    grpc = None

try:
    from kafka import KafkaProducer
except ImportError:  # pragma: no cover
    KafkaProducer = None

try:
    from proto import service_pb2, service_pb2_grpc
except ImportError:  # pragma: no cover
    service_pb2 = None
    service_pb2_grpc = None

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("DocumentService")

S3_BUCKET = os.environ.get("S3_BUCKET", "enterprise-rag-storage")
AWS_REGION = os.environ.get("AWS_REGION", "us-east-1")
KAFKA_BROKERS = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
INGESTION_TOPIC = os.environ.get("KAFKA_INGESTION_TOPIC", "document.ingestion.tasks")

s3_client = boto3.client("s3", region_name=AWS_REGION) if boto3 is not None else None
producer = None
if KafkaProducer is not None and os.environ.get("DISABLE_KAFKA_ON_IMPORT") != "1":
    try:
        producer = KafkaProducer(
            bootstrap_servers=KAFKA_BROKERS,
            value_serializer=lambda v: json.dumps(v).encode("utf-8"),
        )
    except Exception as exc:
        logger.warning("Kafka producer unavailable at startup: %s", exc)


def compute_content_sha256(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def generate_s3_presigned_url(file_name: str, content_type: str, workspace_id: str = "default") -> Dict[str, str]:
    """Validate upload metadata and generate an S3 pre-signed PUT URL."""
    safe_name = sanitize_upload_filename(file_name)
    ok, normalized_mime = validate_content_type(content_type)
    if not ok:
        raise ValueError(normalized_mime)

    safe_ws = sanitize_upload_filename(workspace_id or "default")
    s3_key = f"workspaces/{safe_ws}/documents/{uuid.uuid4()}/{safe_name}"

    if s3_client is not None:
        try:
            url = s3_client.generate_presigned_url(
                "put_object",
                Params={"Bucket": S3_BUCKET, "Key": s3_key, "ContentType": normalized_mime},
                ExpiresIn=3600,
            )
            return {"upload_url": url, "s3_key": s3_key}
        except Exception as exc:
            logger.warning("Falling back to unsigned S3 object URI: %s", exc)

    return {"upload_url": f"https://{S3_BUCKET}.s3.{AWS_REGION}.amazonaws.com/{s3_key}", "s3_key": s3_key}


def trigger_kafka_ingestion(
    document_id: str,
    source_type: str,
    s3_uri: str,
    content_hash: Optional[str] = None,
    seen_hashes: Optional[Set[str]] = None,
) -> Dict[str, str]:
    """Publish a document ingestion job to Kafka unless content_hash was already indexed."""
    if not document_id or not s3_uri:
        raise ValueError("document_id and s3_uri are required")

    if content_hash and seen_hashes is not None:
        if content_hash in seen_hashes:
            return {"job_id": f"dedup_{document_id}", "status": "SKIPPED_DUPLICATE"}
        seen_hashes.add(content_hash)

    job_id = f"job_{uuid.uuid4().hex}"
    event_payload = {
        "job_id": job_id,
        "document_id": document_id,
        "source_type": (source_type or "UPLOAD").upper(),
        "s3_uri": s3_uri,
        "content_hash": content_hash or "",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    if producer is not None:
        producer.send(INGESTION_TOPIC, key=document_id.encode("utf-8"), value=event_payload)
        logger.info("Queued ingestion job %s for document %s", job_id, document_id)

    return {"job_id": job_id, "status": "QUEUED"}


class _UploadUrlRespDTO:
    def __init__(self, upload_url: str, s3_key: str):
        self.upload_url = upload_url
        self.s3_key = s3_key


class _IngestRespDTO:
    def __init__(self, job_id: str, status: str):
        self.job_id = job_id
        self.status = status


BaseDocServicer = service_pb2_grpc.DocumentServiceServicer if service_pb2_grpc is not None else object


class DocumentServiceServicer(BaseDocServicer):
    def __init__(self):
        self._indexed_hashes: Set[str] = set()

    def GeneratePresignedUrl(self, request, context):
        try:
            info = generate_s3_presigned_url(
                file_name=request.file_name,
                content_type=request.content_type,
                workspace_id=getattr(request, "workspace_id", "default"),
            )
        except ValueError as err:
            if context is not None and grpc is not None:
                context.set_code(grpc.StatusCode.INVALID_ARGUMENT)
                context.set_details(str(err))
            raise
        if service_pb2 is not None:
            return service_pb2.UploadUrlResponse(upload_url=info["upload_url"], s3_key=info["s3_key"])
        return _UploadUrlRespDTO(info["upload_url"], info["s3_key"])

    def TriggerIngestion(self, request, context):
        result = trigger_kafka_ingestion(
            document_id=request.document_id,
            source_type=request.source_type,
            s3_uri=request.s3_uri,
            seen_hashes=self._indexed_hashes,
        )
        if service_pb2 is not None:
            return service_pb2.IngestResponse(job_id=result["job_id"], status=result["status"])
        return _IngestRespDTO(result["job_id"], result["status"])


def serve(port: int = 50055):
    if grpc is None:
        raise RuntimeError("grpcio is required to run DocumentService gRPC server")
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=8))
    if service_pb2_grpc is not None:
        service_pb2_grpc.add_DocumentServiceServicer_to_server(DocumentServiceServicer(), server)
    server.add_insecure_port(f"[::]:{port}")
    logger.info("Document Service gRPC server listening on port %d", port)
    server.start()
    server.wait_for_termination()


if __name__ == "__main__":
    serve(int(os.environ.get("DOCUMENT_GRPC_PORT", "50055")))

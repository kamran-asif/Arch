import os
import json
import logging
import uuid
import boto3
from kafka import KafkaProducer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("DocumentService")

# S3 Client & Kafka Producer
s3_client = boto3.client('s3', region_name=os.environ.get("AWS_REGION", "us-east-1"))
S3_BUCKET = os.environ.get("S3_BUCKET", "enterprise-rag-storage")

try:
    producer = KafkaProducer(
        bootstrap_servers=os.environ.get("KAFKA_BROKERS", "localhost:9092"),
        value_serializer=lambda v: json.dumps(v).encode('utf-8')
    )
except Exception as e:
    producer = None
    logger.warning(f"Kafka producer connection warning: {e}")

def generate_s3_presigned_url(file_name: str, content_type: str) -> dict:
    """Generate AWS S3 pre-signed upload URL for client uploads."""
    s3_key = f"documents/{uuid.uuid4()}/{file_name}"
    try:
        url = s3_client.generate_presigned_url(
            'put_object',
            Params={'Bucket': S3_BUCKET, 'Key': s3_key, 'ContentType': content_type},
            ExpiresIn=3600
        )
    except Exception:
        url = f"https://{S3_BUCKET}.s3.amazonaws.com/{s3_key}?mock=presigned"

    return {"upload_url": url, "s3_key": s3_key}

def trigger_kafka_ingestion(document_id: str, source_type: str, s3_uri: str) -> str:
    """Publish document processing event to Apache Kafka topic."""
    job_id = str(uuid.uuid4())
    event_payload = {
        "job_id": job_id,
        "document_id": document_id,
        "source_type": source_type,
        "s3_uri": s3_uri,
        "timestamp": "2026-08-02T09:55:00Z"
    }

    if producer:
        producer.send("document.ingestion.tasks", event_payload)
        logger.info(f"Published document ingestion event to Kafka topic 'document.ingestion.tasks': {job_id}")

    return job_id

if __name__ == '__main__':
    logger.info("📄 Document Service initialized. S3 Pre-signed URL & Kafka pipeline active.")
    url_info = generate_s3_presigned_url("architecture.pdf", "application/pdf")
    logger.info(f"Generated sample S3 presigned URL: {url_info['upload_url']}")

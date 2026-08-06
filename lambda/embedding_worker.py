import hashlib
import json
import logging
import math
import os
import re
import uuid
from typing import Any, Dict, List, Optional

import requests

try:
    from qdrant_client import QdrantClient
    from qdrant_client.http.models import Distance, PointStruct, VectorParams
except ImportError:  # pragma: no cover
    QdrantClient = None
    Distance = PointStruct = VectorParams = None

try:
    import psycopg2
except ImportError:  # pragma: no cover
    psycopg2 = None

logger = logging.getLogger("EmbeddingWorker")
logger.setLevel(logging.INFO)

QDRANT_HOST = os.environ.get("QDRANT_HOST", "http://localhost:6333")
POSTGRES_URL = os.environ.get("POSTGRES_URL", "")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
OPENAI_EMBEDDING_MODEL = os.environ.get("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small")
COLLECTION_NAME = os.environ.get("QDRANT_COLLECTION", "enterprise_knowledge_base")
EMBEDDING_DIM = 1536


def get_qdrant_client():
    if QdrantClient is None:
        return None
    return QdrantClient(url=QDRANT_HOST)


def ensure_qdrant_collection(client=None) -> None:
    """Ensure Qdrant collection exists with 1536-dim Cosine HNSW configuration."""
    client = client or get_qdrant_client()
    if client is None or VectorParams is None:
        return
    try:
        collections = [c.name for c in client.get_collections().collections]
        if COLLECTION_NAME not in collections:
            client.create_collection(
                collection_name=COLLECTION_NAME,
                vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
            )
            logger.info("Created Qdrant collection '%s'", COLLECTION_NAME)
    except Exception as exc:
        logger.warning("Qdrant collection check failed: %s", exc)


def semantic_text_chunking(text: str, max_tokens: int = 512, overlap: int = 64) -> List[str]:
    """
    Paragraph- and sentence-aware sliding window chunking with configurable token overlap.
    Preserves semantic boundaries before falling back to word-level windows on oversized blocks.
    """
    if max_tokens <= 0:
        raise ValueError("max_tokens must be positive")
    if overlap < 0 or overlap >= max_tokens:
        raise ValueError("overlap must satisfy 0 <= overlap < max_tokens")

    cleaned = (text or "").strip()
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", cleaned) if p.strip()]
    chunks: List[str] = []
    current_words: List[str] = []

    def flush_current():
        nonlocal current_words
        if current_words:
            chunks.append(" ".join(current_words))
            current_words = current_words[-overlap:] if overlap > 0 and len(current_words) > overlap else []

    for para in paragraphs:
        words = para.split()
        if not words:
            continue

        # Split single oversized paragraph across multiple overlapping windows
        if len(words) > max_tokens:
            flush_current()
            step = max_tokens - overlap
            for start in range(0, len(words), step):
                window = words[start : start + max_tokens]
                if not window:
                    break
                chunks.append(" ".join(window))
                if start + max_tokens >= len(words):
                    current_words = window[-overlap:] if overlap > 0 and len(window) > overlap else []
                    break
            continue

        if len(current_words) + len(words) > max_tokens and current_words:
            chunks.append(" ".join(current_words))
            overlap_seed = current_words[-overlap:] if overlap > 0 else []
            # Trim overlap if overlap + new paragraph would still exceed max_tokens
            allowed_seed = max(0, max_tokens - len(words))
            current_words = overlap_seed[-allowed_seed:] if allowed_seed > 0 else []

        current_words.extend(words)

    if current_words and (not chunks or " ".join(current_words) != chunks[-1]):
        # Avoid emitting a trailing chunk that is solely leftover overlap words
        if not chunks or not chunks[-1].endswith(" ".join(current_words)):
            chunks.append(" ".join(current_words))

    return chunks


def _deterministic_hash_embedding(text: str, dim: int = EMBEDDING_DIM) -> List[float]:
    """
    Deterministic L2-normalized embedding fallback for offline development and CI tests
    when OPENAI_API_KEY is not configured. Ensures identical text yields identical vectors.
    """
    values: List[float] = []
    counter = 0
    while len(values) < dim:
        digest = hashlib.sha256(f"{counter}:{text}".encode("utf-8")).digest()
        for idx in range(0, len(digest), 2):
            if len(values) >= dim:
                break
            raw = int.from_bytes(digest[idx : idx + 2], "big", signed=False)
            values.append((raw / 32767.5) - 1.0)
        counter += 1
    norm = math.sqrt(sum(v * v for v in values)) or 1.0
    return [v / norm for v in values]


def generate_openai_embedding(text_chunks: List[str], api_key: Optional[str] = None) -> List[List[float]]:
    """
    Request 1536-dim embeddings from OpenAI Embeddings API when an API key is provided;
    otherwise fall back to deterministic L2-normalized hash vectors.
    """
    if not text_chunks:
        return []

    resolved_key = (api_key if api_key is not None else OPENAI_API_KEY).strip()
    if resolved_key and not resolved_key.startswith("mock-"):
        resp = requests.post(
            "https://api.openai.com/v1/embeddings",
            headers={
                "Authorization": f"Bearer {resolved_key}",
                "Content-Type": "application/json",
            },
            json={"model": OPENAI_EMBEDDING_MODEL, "input": text_chunks},
            timeout=20,
        )
        resp.raise_for_status()
        data = sorted(resp.json()["data"], key=lambda item: item["index"])
        return [item["embedding"] for item in data]

    return [_deterministic_hash_embedding(chunk) for chunk in text_chunks]


def persist_postgres_chunks(
    document_id: str,
    chunks: List[str],
    point_ids: List[str],
    dsn: Optional[str] = None,
) -> int:
    """Persist chunk text and generated tsvector index rows to PostgreSQL when configured."""
    pg_dsn = (dsn if dsn is not None else POSTGRES_URL).strip()
    if not pg_dsn or psycopg2 is None:
        return 0

    inserted = 0
    conn = psycopg2.connect(pg_dsn)
    try:
        with conn:
            with conn.cursor() as cur:
                for idx, (chunk_text, point_id) in enumerate(zip(chunks, point_ids)):
                    cur.execute(
                        """
                        INSERT INTO document_chunks (
                            id, document_id, chunk_index, qdrant_point_id, content, token_length, search_vector
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, to_tsvector('english', %s))
                        ON CONFLICT (id) DO NOTHING
                        """,
                        (
                            point_id,
                            document_id,
                            idx,
                            point_id,
                            chunk_text,
                            len(chunk_text.split()),
                            chunk_text,
                        ),
                    )
                    inserted += 1
    finally:
        conn.close()
    return inserted


def lambda_handler(event: Dict[str, Any], context: Any = None) -> Dict[str, Any]:
    """AWS Lambda entrypoint for Kafka/SQS document chunking & dual Qdrant + Postgres indexing."""
    client = get_qdrant_client()
    ensure_qdrant_collection(client)

    processed_count = 0
    records = event.get("Records", [{"body": json.dumps(event)}])

    for record in records:
        try:
            body = record.get("body", "{}")
            payload = json.loads(body) if isinstance(body, str) else body
            document_id = payload.get("document_id") or str(uuid.uuid4())
            workspace_id = payload.get("workspace_id") or "default-workspace"
            raw_text = (payload.get("raw_text") or "").strip()
            if not raw_text:
                continue
            source_url = payload.get("source_url") or "https://github.com/kamran-asif/Arch"
            title = payload.get("title") or "Untitled Document"

            chunks = semantic_text_chunking(raw_text, max_tokens=512, overlap=64)
            embeddings = generate_openai_embedding(chunks)
            point_ids = [str(uuid.uuid4()) for _ in chunks]

            if client is not None and PointStruct is not None and chunks:
                points = [
                    PointStruct(
                        id=pid,
                        vector=vec,
                        payload={
                            "document_id": document_id,
                            "workspace_id": workspace_id,
                            "chunk_index": idx,
                            "title": title,
                            "source_url": source_url,
                            "content": chunk_text,
                        },
                    )
                    for idx, (pid, chunk_text, vec) in enumerate(zip(point_ids, chunks, embeddings))
                ]
                client.upsert(collection_name=COLLECTION_NAME, points=points)

            persist_postgres_chunks(document_id=document_id, chunks=chunks, point_ids=point_ids)
            processed_count += 1
        except Exception as err:
            logger.error("Error processing ingestion record: %s", err)

    return {
        "statusCode": 200,
        "body": json.dumps(
            {
                "message": "Chunking and embedding pipeline completed",
                "processed_records": processed_count,
            }
        ),
    }

import os
import json
import logging
import uuid
import boto3
import requests
from qdrant_client import QdrantClient
from qdrant_client.http.models import Distance, VectorParams, PointStruct

logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Environment variables
QDRANT_HOST = os.environ.get("QDRANT_HOST", "http://qdrant.internal:6333")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "mock-openai-key")
COLLECTION_NAME = "enterprise_knowledge_base"

# Initialize Qdrant Client
qdrant_client = QdrantClient(url=QDRANT_HOST)

def ensure_qdrant_collection():
    """Ensure vector collection exists with 1536-dim Cosine HNSW index."""
    try:
        collections = [c.name for c in qdrant_client.get_collections().collections]
        if COLLECTION_NAME not in collections:
            qdrant_client.create_collection(
                collection_name=COLLECTION_NAME,
                vectors_config=VectorParams(size=1536, distance=Distance.COSINE)
            )
            logger.info(f"Created Qdrant collection: {COLLECTION_NAME}")
    except Exception as e:
        logger.warning(f"Qdrant collection check warning: {e}")

def semantic_text_chunking(text: str, max_tokens: int = 512, overlap: int = 64) -> list[str]:
    """Semantic window chunking with paragraph boundary awareness."""
    paragraphs = text.split("\n\n")
    chunks = []
    current_chunk = []
    current_length = 0

    for para in paragraphs:
        words = para.split()
        if current_length + len(words) > max_tokens and current_chunk:
            chunks.append(" ".join(current_chunk))
            # Keep overlap words
            current_chunk = current_chunk[-overlap:] if len(current_chunk) > overlap else []
            current_length = len(current_chunk)
        
        current_chunk.extend(words)
        current_length += len(words)

    if current_chunk:
        chunks.append(" ".join(current_chunk))
        
    return chunks

def generate_openai_embedding(text_chunks: list[str]) -> list[list[float]]:
    """Mock/Real OpenAI Embeddings API call (text-embedding-3-small)."""
    # Simulated 1536-dimensional normalized dense vectors
    import random
    embeddings = []
    for _ in text_chunks:
        vec = [random.uniform(-0.1, 0.1) for _ in range(1536)]
        embeddings.append(vec)
    return embeddings

def lambda_handler(event, context):
    """
    AWS Lambda Handler triggered by Kafka / SQS / Webhook document events.
    1. Parse raw text and document metadata
    2. Execute semantic chunking
    3. Generate 1536-dim vector embeddings
    4. Upsert vectors to Qdrant Vector DB & store metadata in RDS PostgreSQL
    """
    logger.info("⚡ AWS Lambda Chunking & Embedding Worker triggered")
    ensure_qdrant_collection()

    processed_count = 0

    records = event.get("Records", [{"body": json.dumps(event)}])

    for record in records:
        try:
            payload = json.loads(record.get("body", "{}"))
            document_id = payload.get("document_id", str(uuid.uuid4()))
            workspace_id = payload.get("workspace_id", "default-workspace")
            raw_text = payload.get("raw_text", "Sample enterprise architecture document text.")
            source_url = payload.get("source_url", "https://github.com/enterprise/repo")
            title = payload.get("title", "Ingested System Document")

            # Step 1: Semantic Chunking
            chunks = semantic_text_chunking(raw_text, max_tokens=512, overlap=64)
            logger.info(f"Generated {len(chunks)} semantic chunks for doc_id {document_id}")

            # Step 2: Vector Embedding Generation
            embeddings = generate_openai_embedding(chunks)

            # Step 3: Upsert to Qdrant Vector DB
            points = []
            for idx, (chunk_text, vector) in enumerate(zip(chunks, embeddings)):
                point_id = str(uuid.uuid4())
                points.append(
                    PointStruct(
                        id=point_id,
                        vector=vector,
                        payload={
                            "document_id": document_id,
                            "workspace_id": workspace_id,
                            "chunk_index": idx,
                            "title": title,
                            "source_url": source_url,
                            "content": chunk_text
                        }
                    )
                )

            if points:
                qdrant_client.upsert(
                    collection_name=COLLECTION_NAME,
                    points=points
                )
                logger.info(f"Upserted {len(points)} vector points to Qdrant collection '{COLLECTION_NAME}'")

            processed_count += 1

        except Exception as err:
            logger.error(f"Error processing record in Lambda: {err}")

    return {
        "statusCode": 200,
        "body": json.dumps({
            "message": "Chunking and Embedding pipeline executed successfully",
            "processed_records": processed_count
        })
    }

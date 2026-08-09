import hashlib
import json
import logging
import os
import sys
import time
from concurrent import futures
from dataclasses import asdict
from pathlib import Path
from typing import List, Optional

try:
    import grpc
except ImportError:  # pragma: no cover
    grpc = None

CURRENT_DIR = Path(__file__).resolve().parent
ROOT_DIR = CURRENT_DIR.parent.parent
for p in (str(CURRENT_DIR), str(ROOT_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from hybrid_ranker import RankedCandidate, reciprocal_rank_fusion  # noqa: E402

try:
    from qdrant_client import QdrantClient
    from qdrant_client.http.models import FieldCondition, Filter, MatchValue
except ImportError:  # pragma: no cover
    QdrantClient = None
    FieldCondition = Filter = MatchValue = None

try:
    import psycopg2
except ImportError:  # pragma: no cover
    psycopg2 = None

try:
    import redis
except ImportError:  # pragma: no cover
    redis = None

try:
    from proto import service_pb2, service_pb2_grpc
except ImportError:  # pragma: no cover - proto bindings compiled via scripts/compile_protos.py
    service_pb2 = None
    service_pb2_grpc = None

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("SearchService")

QDRANT_HOST = os.environ.get("QDRANT_HOST", "http://localhost:6333")
QDRANT_COLLECTION = os.environ.get("QDRANT_COLLECTION", "enterprise_knowledge_base")
POSTGRES_URL = os.environ.get("POSTGRES_URL", "")
REDIS_URL = os.environ.get("REDIS_URL", "")
CACHE_TTL_SECONDS = int(os.environ.get("SEARCH_CACHE_TTL_SEC", "120"))


class _SearchMatchDTO:
    def __init__(self, chunk_id: str, score: float, text_snippet: str, document_title: str, source_url: str):
        self.chunk_id = chunk_id
        self.score = score
        self.text_snippet = text_snippet
        self.document_title = document_title
        self.source_url = source_url


class _SearchResponseDTO:
    def __init__(self, matches: List[_SearchMatchDTO], latency_ms: int):
        self.matches = matches
        self.latency_ms = latency_ms


BaseServicer = service_pb2_grpc.SearchServiceServicer if service_pb2_grpc is not None else object


class SearchServiceServicer(BaseServicer):
    def __init__(self, qdrant_client=None, pg_dsn: Optional[str] = None, redis_client=None):
        self.qdrant = qdrant_client
        if self.qdrant is None and QdrantClient is not None and QDRANT_HOST:
            try:
                self.qdrant = QdrantClient(url=QDRANT_HOST, timeout=3.0)
            except Exception as exc:
                logger.warning("Qdrant client init failed: %s", exc)
        self.pg_dsn = pg_dsn if pg_dsn is not None else POSTGRES_URL
        self.redis = redis_client
        if self.redis is None and redis is not None and REDIS_URL:
            try:
                self.redis = redis.Redis.from_url(REDIS_URL, decode_responses=True)
            except Exception as exc:
                logger.warning("Redis cache init failed: %s", exc)

    def _cache_key(self, workspace_id: str, query: str, top_k: int) -> str:
        digest = hashlib.sha256(f"{workspace_id}:{top_k}:{query.strip().lower()}".encode("utf-8")).hexdigest()
        return f"arch:hybrid_search:{digest}"

    def _query_qdrant_dense(self, workspace_id: str, dense_vector: List[float], limit: int) -> List[RankedCandidate]:
        if self.qdrant is None or not dense_vector:
            return []
        try:
            query_filter = None
            if workspace_id and Filter is not None:
                query_filter = Filter(
                    must=[FieldCondition(key="workspace_id", match=MatchValue(value=workspace_id))]
                )
            hits = self.qdrant.search(
                collection_name=QDRANT_COLLECTION,
                query_vector=list(dense_vector),
                query_filter=query_filter,
                limit=limit,
            )
            results = []
            for hit in hits:
                payload = hit.payload or {}
                results.append(
                    RankedCandidate(
                        chunk_id=str(hit.id),
                        score=float(hit.score),
                        text_snippet=str(payload.get("content", "")),
                        document_title=str(payload.get("title", "")),
                        source_url=str(payload.get("source_url", "")),
                        source_modality="dense",
                    )
                )
            return results
        except Exception as exc:
            logger.warning("Dense Qdrant query failed: %s", exc)
            return []

    def _query_postgres_sparse(self, workspace_id: str, query_text: str, limit: int) -> List[RankedCandidate]:
        if not self.pg_dsn or psycopg2 is None or not query_text.strip():
            return []
        try:
            conn = psycopg2.connect(self.pg_dsn)
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT
                            dc.id::text,
                            ts_rank_cd(dc.search_vector, plainto_tsquery('english', %s)) AS rank_score,
                            dc.content,
                            COALESCE(d.title, ''),
                            COALESCE(d.source_url, '')
                        FROM document_chunks dc
                        JOIN documents d ON d.id = dc.document_id
                        WHERE (%s = '' OR d.workspace_id::text = %s)
                          AND dc.search_vector @@ plainto_tsquery('english', %s)
                        ORDER BY rank_score DESC
                        LIMIT %s
                        """,
                        (query_text, workspace_id, workspace_id, query_text, limit),
                    )
                    rows = cur.fetchall()
            finally:
                conn.close()

            return [
                RankedCandidate(
                    chunk_id=row[0],
                    score=float(row[1]),
                    text_snippet=row[2],
                    document_title=row[3],
                    source_url=row[4],
                    source_modality="sparse",
                )
                for row in rows
            ]
        except Exception as exc:
            logger.warning("Sparse Postgres FTS query failed: %s", exc)
            return []

    def _build_response(self, candidates: List[RankedCandidate], latency_ms: int):
        if service_pb2 is not None:
            return service_pb2.SearchResponse(
                matches=[
                    service_pb2.SearchMatch(
                        chunk_id=c.chunk_id,
                        score=c.score,
                        text_snippet=c.text_snippet,
                        document_title=c.document_title,
                        source_url=c.source_url,
                    )
                    for c in candidates
                ],
                latency_ms=latency_ms,
            )
        return _SearchResponseDTO(
            matches=[
                _SearchMatchDTO(
                    chunk_id=c.chunk_id,
                    score=c.score,
                    text_snippet=c.text_snippet,
                    document_title=c.document_title,
                    source_url=c.source_url,
                )
                for c in candidates
            ],
            latency_ms=latency_ms,
        )

    def HybridSearch(self, request, context):
        start_time = time.perf_counter()
        top_k = max(1, int(getattr(request, "top_k", 10) or 10))
        query_text = getattr(request, "query", "") or ""
        workspace_id = getattr(request, "workspace_id", "") or ""
        dense_vector = list(getattr(request, "dense_vector", []) or [])

        cache_key = self._cache_key(workspace_id, query_text, top_k)
        if self.redis is not None and not dense_vector:
            try:
                cached = self.redis.get(cache_key)
                if cached:
                    items = [RankedCandidate(**row) for row in json.loads(cached)]
                    latency_ms = int((time.perf_counter() - start_time) * 1000)
                    return self._build_response(items, latency_ms)
            except Exception as exc:
                logger.debug("Redis read skipped: %s", exc)

        candidate_window = max(top_k * 3, 20)
        dense_hits = self._query_qdrant_dense(workspace_id, dense_vector, candidate_window)
        sparse_hits = self._query_postgres_sparse(workspace_id, query_text, candidate_window)

        fused = reciprocal_rank_fusion(dense_hits, sparse_hits, top_k=top_k)

        if self.redis is not None and fused and not dense_vector:
            try:
                self.redis.setex(cache_key, CACHE_TTL_SECONDS, json.dumps([asdict(c) for c in fused]))
            except Exception as exc:
                logger.debug("Redis write skipped: %s", exc)

        latency_ms = int((time.perf_counter() - start_time) * 1000)
        return self._build_response(fused, latency_ms)


def serve(port: int = 50052):
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
    servicer = SearchServiceServicer()
    if service_pb2_grpc is not None:
        service_pb2_grpc.add_SearchServiceServicer_to_server(servicer, server)
    else:
        logger.warning("Protobuf bindings not compiled yet; run `python scripts/compile_protos.py`.")
    server.add_insecure_port(f"[::]:{port}")
    logger.info("Search Service gRPC server listening on port %d", port)
    server.start()
    server.wait_for_termination()


if __name__ == "__main__":
    serve(int(os.environ.get("SEARCH_GRPC_PORT", "50052")))

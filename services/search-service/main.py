import time
import logging
from concurrent import futures
import grpc
from qdrant_client import QdrantClient

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("SearchService")

class SearchServiceServicer:
    def __init__(self):
        self.qdrant = QdrantClient("http://localhost:6333")

    def HybridSearch(self, request, context):
        start_time = time.time()
        logger.info(f"[SearchService] Performing hybrid search for query: '{request.query}' in workspace {request.workspace_id}")
        
        # Simulated hybrid search merging Qdrant dense vector score + Postgres BM25 text score
        matches = [
            {
                "chunk_id": "chk-1001",
                "score": 0.96,
                "text_snippet": "Next.js + Apollo GraphQL Gateway connects to internal gRPC microservices.",
                "document_title": "Enterprise Architecture Blueprints",
                "source_url": "https://github.com/enterprise/docs/arch.md"
            },
            {
                "chunk_id": "chk-1002",
                "score": 0.91,
                "text_snippet": "AWS Lambda processes Kafka document ingestion events for semantic chunking and embedding generation.",
                "document_title": "Data Pipeline Documentation",
                "source_url": "https://github.com/enterprise/docs/pipeline.md"
            }
        ]

        latency_ms = int((time.time() - start_time) * 1000)
        
        # Construct mock response object
        class SearchMatchMock:
            def __init__(self, m):
                self.chunk_id = m["chunk_id"]
                self.score = m["score"]
                self.text_snippet = m["text_snippet"]
                self.document_title = m["document_title"]
                self.source_url = m["source_url"]

        class SearchResponseMock:
            def __init__(self, match_list, lat):
                self.matches = [SearchMatchMock(m) for m in match_list]
                self.latency_ms = lat

        return SearchResponseMock(matches, latency_ms)

def serve():
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
    server.add_insecure_port('[::]:50052')
    logger.info("🔍 Search Service gRPC server listening on port 50052...")
    server.start()
    server.wait_for_termination()

if __name__ == '__main__':
    serve()

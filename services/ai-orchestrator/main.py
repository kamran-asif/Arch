import logging
import operator
import os
import sys
import time
from concurrent import futures
from pathlib import Path
from typing import Annotated, Any, Callable, Dict, List, Optional, TypedDict

try:
    import grpc
except ImportError:  # pragma: no cover
    grpc = None

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
CURRENT_DIR = Path(__file__).resolve().parent
SEARCH_DIR = ROOT_DIR / "services" / "search-service"
for p in (str(CURRENT_DIR), str(ROOT_DIR), str(SEARCH_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from guardrails import detect_prompt_injection, verify_citation_grounding  # noqa: E402
from hybrid_ranker import RankedCandidate, reciprocal_rank_fusion  # noqa: E402

try:
    from langgraph.graph import END, StateGraph
except ImportError:  # pragma: no cover
    END = "__end__"
    StateGraph = None

try:
    from proto import service_pb2, service_pb2_grpc
except ImportError:  # pragma: no cover
    service_pb2 = None
    service_pb2_grpc = None

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("AIOrchestrator")

MIN_CONFIDENCE_THRESHOLD = float(os.environ.get("RAG_MIN_CONFIDENCE", "0.012"))
MAX_REFINEMENT_ATTEMPTS = int(os.environ.get("RAG_MAX_ATTEMPTS", "2"))


class RAGState(TypedDict):
    session_id: str
    user_id: str
    question: str
    rewritten_query: str
    workspace_id: str
    attempt: int
    # Annotated list reducers allow safe parallel fan-out across Retriever, Search, and Reasoning nodes
    dense_candidates: Annotated[List[Dict[str, Any]], operator.add]
    sparse_candidates: Annotated[List[Dict[str, Any]], operator.add]
    reasoning_chain: Annotated[List[str], operator.add]
    reranked_chunks: List[Dict[str, Any]]
    citations: List[Dict[str, str]]
    final_response: str
    confidence_score: float


DenseRetrieverFn = Callable[[str, str], List[Dict[str, Any]]]
SparseRetrieverFn = Callable[[str, str], List[Dict[str, Any]]]


def _default_dense_retriever(query: str, workspace_id: str) -> List[Dict[str, Any]]:
    """Fallback local knowledge base dense retriever when Qdrant is not reachable."""
    corpus = [
        {
            "chunk_id": "vec-kafka-101",
            "title": "Kafka Ingestion & Backpressure Architecture",
            "content": "Webhook deliveries from GitHub, Slack, Jira, and Google Drive publish into partitioned Kafka topics before AWS Lambda workers chunk and embed documents.",
            "source_url": "https://github.com/kamran-asif/Arch/blob/main/architecture_spec.md",
            "score": 0.91,
        },
        {
            "chunk_id": "vec-qdrant-204",
            "title": "Qdrant HNSW Dense Vector Index",
            "content": "Qdrant stores 1536-dimensional Cosine vectors indexed with HNSW (m=16, ef_construct=100) filtered by tenant workspace_id.",
            "source_url": "https://github.com/kamran-asif/Arch/blob/main/db/schema.sql",
            "score": 0.88,
        },
    ]
    q_terms = set(query.lower().split())
    scored = []
    for doc in corpus:
        overlap = sum(1 for t in q_terms if t in doc["content"].lower() or t in doc["title"].lower())
        scored.append({**doc, "score": round(min(0.99, doc["score"] + 0.02 * overlap), 4)})
    return scored


def _default_sparse_retriever(query: str, workspace_id: str) -> List[Dict[str, Any]]:
    """Fallback lexical retriever mirroring PostgreSQL GIN tsvector ranking."""
    corpus = [
        {
            "chunk_id": "bm25-pg-305",
            "title": "PostgreSQL Multi-Tenant GIN Full-Text Search",
            "content": "document_chunks maintains a GIN-indexed tsvector column ranked with ts_rank_cd for exact identifier, SKU, and error-code matching.",
            "source_url": "https://github.com/kamran-asif/Arch/blob/main/db/schema.sql",
            "score": 0.87,
        },
        {
            "chunk_id": "vec-kafka-101",
            "title": "Kafka Ingestion & Backpressure Architecture",
            "content": "Webhook deliveries from GitHub, Slack, Jira, and Google Drive publish into partitioned Kafka topics before AWS Lambda workers chunk and embed documents.",
            "source_url": "https://github.com/kamran-asif/Arch/blob/main/architecture_spec.md",
            "score": 0.83,
        },
    ]
    q_terms = set(query.lower().split())
    scored = []
    for doc in corpus:
        overlap = sum(1 for t in q_terms if t in doc["content"].lower() or t in doc["title"].lower())
        scored.append({**doc, "score": round(doc["score"] + 0.05 * overlap, 4)})
    return scored


def make_nodes(
    dense_fn: Optional[DenseRetrieverFn] = None,
    sparse_fn: Optional[SparseRetrieverFn] = None,
):
    dense_retriever = dense_fn or _default_dense_retriever
    sparse_retriever = sparse_fn or _default_sparse_retriever

    def planner_node(state: RAGState) -> Dict[str, Any]:
        attempt = state.get("attempt", 0) + 1
        base_q = state["question"].strip()
        rewritten = base_q if attempt == 1 else f"{base_q} architecture specification hybrid retrieval"
        return {
            "attempt": attempt,
            "rewritten_query": rewritten,
            "reasoning_chain": [f"Planner (attempt {attempt}): active query='{rewritten}'"],
        }

    def retriever_agent_node(state: RAGState) -> Dict[str, Any]:
        query = state.get("rewritten_query") or state["question"]
        hits = dense_retriever(query, state.get("workspace_id", ""))
        return {"dense_candidates": hits}

    def search_agent_node(state: RAGState) -> Dict[str, Any]:
        query = state.get("rewritten_query") or state["question"]
        hits = sparse_retriever(query, state.get("workspace_id", ""))
        return {"sparse_candidates": hits}

    def reasoning_agent_node(state: RAGState) -> Dict[str, Any]:
        return {
            "reasoning_chain": [
                "Reasoning: executing parallel dense vector + sparse BM25 retrieval for Reciprocal Rank Fusion."
            ]
        }

    def hybrid_reranker_node(state: RAGState) -> Dict[str, Any]:
        dense_candidates = [
            RankedCandidate(
                chunk_id=c["chunk_id"],
                score=float(c.get("score", 0.0)),
                text_snippet=c.get("content", ""),
                document_title=c.get("title", ""),
                source_url=c.get("source_url", ""),
                source_modality="dense",
            )
            for c in state.get("dense_candidates", [])
        ]
        sparse_candidates = [
            RankedCandidate(
                chunk_id=c["chunk_id"],
                score=float(c.get("score", 0.0)),
                text_snippet=c.get("content", ""),
                document_title=c.get("title", ""),
                source_url=c.get("source_url", ""),
                source_modality="sparse",
            )
            for c in state.get("sparse_candidates", [])
        ]

        fused = reciprocal_rank_fusion(dense_candidates, sparse_candidates, top_k=3)
        top_score = fused[0].score if fused else 0.0
        reranked_dicts = [
            {
                "chunk_id": item.chunk_id,
                "title": item.document_title,
                "content": item.text_snippet,
                "source_url": item.source_url,
                "rrf_score": item.score,
                "modality": item.source_modality,
            }
            for item in fused
        ]
        return {
            "reranked_chunks": reranked_dicts,
            "confidence_score": top_score,
            "reasoning_chain": [f"Reranker: fused {len(reranked_dicts)} unique chunks (top_rrf={top_score:.5f})."],
        }

    def should_refine_query(state: RAGState) -> str:
        if (
            state.get("confidence_score", 0.0) < MIN_CONFIDENCE_THRESHOLD
            and state.get("attempt", 1) < MAX_REFINEMENT_ATTEMPTS
        ):
            return "planner"
        return "llm_synthesis"

    def llm_citation_synthesis_node(state: RAGState) -> Dict[str, Any]:
        chunks = state.get("reranked_chunks", [])
        citations = [
            {"id": f"[{idx + 1}]", "title": c["title"], "chunk_id": c["chunk_id"]}
            for idx, c in enumerate(chunks)
        ]
        if not chunks:
            answer = "No matching context chunks were found in the workspace knowledge base."
        else:
            context_lines = [f"{idx + 1}. {c['title']}: {c['content']}" for idx, c in enumerate(chunks)]
            citation_lines = [f"- {cit['id']} {cit['title']} ({cit['chunk_id']})" for cit in citations]
            answer = (
                "Synthesized from hybrid RAG context:\n\n"
                + "\n".join(context_lines)
                + "\n\nCitations:\n"
                + "\n".join(citation_lines)
            )
        return {"citations": citations, "final_response": answer}

    return (
        planner_node,
        retriever_agent_node,
        search_agent_node,
        reasoning_agent_node,
        hybrid_reranker_node,
        should_refine_query,
        llm_citation_synthesis_node,
    )


def build_multi_agent_graph(
    dense_fn: Optional[DenseRetrieverFn] = None,
    sparse_fn: Optional[SparseRetrieverFn] = None,
):
    (
        planner_node,
        retriever_agent_node,
        search_agent_node,
        reasoning_agent_node,
        hybrid_reranker_node,
        should_refine_query,
        llm_citation_synthesis_node,
    ) = make_nodes(dense_fn=dense_fn, sparse_fn=sparse_fn)

    if StateGraph is None:
        raise RuntimeError("langgraph is required to compile the orchestrator state machine")

    workflow = StateGraph(RAGState)
    workflow.add_node("planner", planner_node)
    workflow.add_node("retriever", retriever_agent_node)
    workflow.add_node("search", search_agent_node)
    workflow.add_node("reasoning", reasoning_agent_node)
    workflow.add_node("reranker", hybrid_reranker_node)
    workflow.add_node("llm_synthesis", llm_citation_synthesis_node)

    workflow.set_entry_point("planner")
    workflow.add_edge("planner", "retriever")
    workflow.add_edge("planner", "search")
    workflow.add_edge("planner", "reasoning")

    workflow.add_edge("retriever", "reranker")
    workflow.add_edge("search", "reranker")
    workflow.add_edge("reasoning", "reranker")

    workflow.add_conditional_edges(
        "reranker",
        should_refine_query,
        {"planner": "planner", "llm_synthesis": "llm_synthesis"},
    )
    workflow.add_edge("llm_synthesis", END)
    return workflow.compile()


def execute_rag_query(
    question: str,
    session_id: str = "default-session",
    user_id: str = "anonymous",
    workspace_id: str = "default-workspace",
    dense_fn: Optional[DenseRetrieverFn] = None,
    sparse_fn: Optional[SparseRetrieverFn] = None,
) -> RAGState:
    flagged, reason = detect_prompt_injection(question)
    if flagged:
        return {
            "session_id": session_id,
            "user_id": user_id,
            "question": question,
            "rewritten_query": "",
            "workspace_id": workspace_id,
            "attempt": 0,
            "dense_candidates": [],
            "sparse_candidates": [],
            "reasoning_chain": [f"Guardrail halted execution: {reason}"],
            "reranked_chunks": [],
            "citations": [],
            "final_response": "Request blocked by enterprise safety guardrails.",
            "confidence_score": 0.0,
        }

    initial_state: RAGState = {
        "session_id": session_id,
        "user_id": user_id,
        "question": question,
        "rewritten_query": "",
        "workspace_id": workspace_id,
        "attempt": 0,
        "dense_candidates": [],
        "sparse_candidates": [],
        "reasoning_chain": [],
        "reranked_chunks": [],
        "citations": [],
        "final_response": "",
        "confidence_score": 0.0,
    }
    if StateGraph is not None:
        graph = build_multi_agent_graph(dense_fn=dense_fn, sparse_fn=sparse_fn)
        return graph.invoke(initial_state)

    # Lightweight sequential execution fallback if langgraph is not installed in minimal test env
    (
        planner_node,
        retriever_agent_node,
        search_agent_node,
        reasoning_agent_node,
        hybrid_reranker_node,
        should_refine_query,
        llm_citation_synthesis_node,
    ) = make_nodes(dense_fn=dense_fn, sparse_fn=sparse_fn)

    state: Dict[str, Any] = dict(initial_state)

    def _apply(delta: Dict[str, Any]):
        for key, val in delta.items():
            if key in ("dense_candidates", "sparse_candidates", "reasoning_chain"):
                state[key] = list(state.get(key, [])) + list(val)
            else:
                state[key] = val

    while True:
        _apply(planner_node(state))  # type: ignore[arg-type]
        _apply(retriever_agent_node(state))  # type: ignore[arg-type]
        _apply(search_agent_node(state))  # type: ignore[arg-type]
        _apply(reasoning_agent_node(state))  # type: ignore[arg-type]
        _apply(hybrid_reranker_node(state))  # type: ignore[arg-type]
        if should_refine_query(state) == "llm_synthesis":  # type: ignore[arg-type]
            break
    _apply(llm_citation_synthesis_node(state))  # type: ignore[arg-type]
    return state  # type: ignore[return-value]


class _WorkflowChunkDTO:
    def __init__(self, node_id: str, step_type: str, token_chunk: str, confidence_score: float, is_final: bool):
        self.node_id = node_id
        self.step_type = step_type
        self.token_chunk = token_chunk
        self.confidence_score = confidence_score
        self.is_final = is_final


BaseOrchestratorServicer = (
    service_pb2_grpc.AIOrchestratorServicer if service_pb2_grpc is not None else object
)


class AIOrchestratorServicer(BaseOrchestratorServicer):
    def ExecuteLangGraphWorkflow(self, request, context):
        final_state = execute_rag_query(
            question=request.prompt,
            session_id=request.session_id,
            user_id=request.user_id,
            workspace_id=request.workspace_id,
        )
        tokens = final_state["final_response"].split(" ")
        for idx, token in enumerate(tokens):
            is_last = idx == len(tokens) - 1
            chunk_text = token + ("" if is_last else " ")
            if service_pb2 is not None:
                yield service_pb2.WorkflowResponse(
                    node_id="llm_synthesis",
                    step_type="MULTI_AGENT_RAG",
                    token_chunk=chunk_text,
                    confidence_score=float(final_state["confidence_score"]),
                    is_final=is_last,
                )
            else:
                yield _WorkflowChunkDTO(
                    node_id="llm_synthesis",
                    step_type="MULTI_AGENT_RAG",
                    token_chunk=chunk_text,
                    confidence_score=float(final_state["confidence_score"]),
                    is_final=is_last,
                )
            time.sleep(0.01)


def serve_grpc(port: int = 50053):
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
    servicer = AIOrchestratorServicer()
    if service_pb2_grpc is not None:
        service_pb2_grpc.add_AIOrchestratorServicer_to_server(servicer, server)
    else:
        logger.warning("Protobuf bindings not compiled yet; run `python scripts/compile_protos.py`.")
    server.add_insecure_port(f"[::]:{port}")
    logger.info("LangGraph Multi-Agent RAG Orchestrator listening on port %d", port)
    server.start()
    server.wait_for_termination()


if __name__ == "__main__":
    serve_grpc(int(os.environ.get("ORCHESTRATOR_GRPC_PORT", "50053")))

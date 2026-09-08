import importlib.util
from pathlib import Path

ORCH_PATH = Path(__file__).resolve().parent.parent / "services" / "ai-orchestrator" / "main.py"
spec = importlib.util.spec_from_file_location("ai_orchestrator_main", ORCH_PATH)
orch = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(orch)


def test_orchestrator_merges_parallel_retrievers_and_formats_citations():
    state = orch.execute_rag_query(
        question="How does Kafka decouple webhook spikes before Qdrant indexing?",
        session_id="sess-test-1",
        user_id="usr-1",
        workspace_id="ws-1",
    )
    assert state["attempt"] == 1
    assert len(state["reranked_chunks"]) >= 1
    assert state["reranked_chunks"][0]["chunk_id"] == "vec-kafka-101"
    assert len(state["citations"]) == len(state["reranked_chunks"])
    assert "[1]" in state["final_response"]


def test_orchestrator_cyclic_refinement_triggers_when_first_pass_is_empty():
    attempts_seen = []

    def empty_then_hit_dense(query: str, ws: str):
        attempts_seen.append(query)
        if "hybrid retrieval" not in query:
            return []
        return [
            {
                "chunk_id": "recovered-1",
                "title": "Recovered Spec",
                "content": "Query expansion recovered relevant hybrid architecture context.",
                "source_url": "https://github.com/kamran-asif/Arch",
                "score": 0.93,
            }
        ]

    state = orch.execute_rag_query(
        question="ambiguous prompt",
        dense_fn=empty_then_hit_dense,
        sparse_fn=lambda q, ws: [],
    )
    assert state["attempt"] == 2
    assert len(attempts_seen) == 2
    assert state["reranked_chunks"][0]["chunk_id"] == "recovered-1"

import math
import sys
from pathlib import Path

SEARCH_DIR = Path(__file__).resolve().parent.parent / "services" / "search-service"
if str(SEARCH_DIR) not in sys.path:
    sys.path.insert(0, str(SEARCH_DIR))

from hybrid_ranker import RankedCandidate, reciprocal_rank_fusion  # noqa: E402
from main import SearchServiceServicer  # noqa: E402


def test_rrf_boosts_overlapping_dense_and_sparse_candidates():
    dense = [
        RankedCandidate("doc-dense-only", 0.95, "dense text", "Doc A", "https://a"),
        RankedCandidate("doc-shared", 0.89, "shared hybrid chunk", "Doc Shared", "https://shared"),
    ]
    sparse = [
        RankedCandidate("doc-sparse-only", 14.2, "sparse text", "Doc B", "https://b"),
        RankedCandidate("doc-shared", 11.7, "shared hybrid chunk", "Doc Shared", "https://shared"),
    ]

    fused = reciprocal_rank_fusion(dense, sparse, top_k=3, rrf_k=60)
    assert fused[0].chunk_id == "doc-shared"
    assert fused[0].source_modality == "hybrid"
    expected_shared = (1.0 / 62.0) + (1.0 / 62.0)
    assert math.isclose(fused[0].score, round(expected_shared, 6), rel_tol=1e-6)


def test_rrf_deduplicates_within_same_modality_and_respects_top_k():
    dense = [
        RankedCandidate("dup-1", 0.91, "first", "T1", "u1"),
        RankedCandidate("dup-1", 0.50, "duplicate lower score", "T1", "u1"),
        RankedCandidate("c-2", 0.80, "second", "T2", "u2"),
        RankedCandidate("c-3", 0.70, "third", "T3", "u3"),
    ]
    fused = reciprocal_rank_fusion(dense, [], top_k=2, rrf_k=60)
    assert [c.chunk_id for c in fused] == ["dup-1", "c-2"]


def test_search_servicer_uses_redis_cache_on_repeat_query():
    class FakeRedis:
        def __init__(self):
            self.store = {}

        def get(self, key):
            return self.store.get(key)

        def setex(self, key, ttl, val):
            self.store[key] = val

    class Req:
        query = "kafka backpressure"
        top_k = 2
        workspace_id = "ws-1"
        dense_vector = []

    fake_redis = FakeRedis()
    servicer = SearchServiceServicer(qdrant_client=None, pg_dsn="", redis_client=fake_redis)
    calls = {"sparse": 0}

    def fake_sparse(ws, q, limit):
        calls["sparse"] += 1
        return [RankedCandidate("chk-99", 4.5, "Kafka buffers bursts", "Kafka Spec", "https://spec")]

    servicer._query_postgres_sparse = fake_sparse  # type: ignore[method-assign]

    res1 = servicer.HybridSearch(Req(), None)
    res2 = servicer.HybridSearch(Req(), None)
    assert len(res1.matches) == 1
    assert res2.matches[0].chunk_id == "chk-99"
    assert calls["sparse"] == 1

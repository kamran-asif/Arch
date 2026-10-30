import sys
from pathlib import Path

SEARCH_DIR = Path(__file__).resolve().parent.parent / "services" / "search-service"
if str(SEARCH_DIR) not in sys.path:
    sys.path.insert(0, str(SEARCH_DIR))

from hybrid_ranker import RankedCandidate  # noqa: E402
from mmr import jaccard_similarity, maximal_marginal_relevance  # noqa: E402


def test_mmr_demotes_near_duplicate_chunk_in_favor_of_complementary_topic():
    candidates = [
        RankedCandidate(
            "c1",
            0.032,
            "Kafka buffers GitHub webhook bursts before AWS Lambda workers process chunks",
            "Kafka Architecture",
            "https://arch/1",
        ),
        RankedCandidate(
            "c1-clone",
            0.031,
            "Kafka buffers GitHub webhook bursts before AWS Lambda workers process document chunks",
            "Kafka Architecture Copy",
            "https://arch/1b",
        ),
        RankedCandidate(
            "c2-diverse",
            0.027,
            "PostgreSQL GIN tsvector index executes lexical ts_rank_cd sparse search across workspaces",
            "Postgres FTS Spec",
            "https://arch/2",
        ),
    ]

    selected = maximal_marginal_relevance(candidates, top_k=2, lambda_mult=0.55)
    assert [c.chunk_id for c in selected] == ["c1", "c2-diverse"]
    assert jaccard_similarity(candidates[0].text_snippet, candidates[1].text_snippet) > 0.8

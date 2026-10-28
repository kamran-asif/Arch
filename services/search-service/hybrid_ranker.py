from dataclasses import dataclass
from typing import Dict, Iterable, List


@dataclass(frozen=True)
class RankedCandidate:
    chunk_id: str
    score: float
    text_snippet: str
    document_title: str
    source_url: str
    source_modality: str = "hybrid"


def reciprocal_rank_fusion(
    dense_hits: Iterable[RankedCandidate],
    sparse_hits: Iterable[RankedCandidate],
    top_k: int = 10,
    rrf_k: int = 60,
    dense_weight: float = 1.0,
    sparse_weight: float = 1.0,
    diversify_mmr: bool = False,
    mmr_lambda: float = 0.72,
) -> List[RankedCandidate]:
    """
    Merge dense vector search candidates (Qdrant HNSW) and sparse lexical candidates
    (PostgreSQL GIN tsvector / BM25) using Reciprocal Rank Fusion (RRF):

        score(d) = sum_{list L} weight_L / (rrf_k + rank_L(d))

    RRF avoids uncalibrated score-scale mismatches between cosine similarity [-1, 1]
    and unbounded ts_rank_cd / BM25 scores.
    """
    if top_k <= 0:
        return []
    if rrf_k <= 0:
        raise ValueError("rrf_k must be positive")

    fused_scores: Dict[str, float] = {}
    exemplars: Dict[str, RankedCandidate] = {}
    modalities: Dict[str, set] = {}

    for weight, label, hits in (
        (dense_weight, "dense", list(dense_hits)),
        (sparse_weight, "sparse", list(sparse_hits)),
    ):
        # Ensure deterministic ordering by input score descending before assigning 1-based ranks
        ordered = sorted(hits, key=lambda item: item.score, reverse=True)
        seen_in_list = set()
        rank = 0
        for candidate in ordered:
            if not candidate.chunk_id or candidate.chunk_id in seen_in_list:
                continue
            seen_in_list.add(candidate.chunk_id)
            rank += 1
            fused_scores[candidate.chunk_id] = fused_scores.get(candidate.chunk_id, 0.0) + (
                weight / float(rrf_k + rank)
            )
            modalities.setdefault(candidate.chunk_id, set()).add(label)
            if candidate.chunk_id not in exemplars or (
                not exemplars[candidate.chunk_id].text_snippet and candidate.text_snippet
            ):
                exemplars[candidate.chunk_id] = candidate

    ranked_ids = sorted(
        fused_scores.keys(),
        key=lambda cid: (fused_scores[cid], exemplars[cid].score, cid),
        reverse=True,
    )
    if not diversify_mmr:
        ranked_ids = ranked_ids[:top_k]

    results: List[RankedCandidate] = []
    for cid in ranked_ids:
        base = exemplars[cid]
        mod_set = modalities[cid]
        modality = "hybrid" if len(mod_set) > 1 else next(iter(mod_set))
        results.append(
            RankedCandidate(
                chunk_id=cid,
                score=round(fused_scores[cid], 6),
                text_snippet=base.text_snippet,
                document_title=base.document_title,
                source_url=base.source_url,
                source_modality=modality,
            )
        )
    if diversify_mmr:
        from mmr import maximal_marginal_relevance

        return maximal_marginal_relevance(results, top_k=top_k, lambda_mult=mmr_lambda)
    return results

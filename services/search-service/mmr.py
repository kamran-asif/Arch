import re
from typing import List, Sequence, Set

from hybrid_ranker import RankedCandidate

_TOKEN_RE = re.compile(r"[A-Za-z0-9_]+")


def _tokenize(text: str) -> Set[str]:
    return {m.group(0).lower() for m in _TOKEN_RE.finditer(text or "")}


def jaccard_similarity(a: str, b: str) -> float:
    ta, tb = _tokenize(a), _tokenize(b)
    if not ta or not tb:
        return 0.0
    union = len(ta | tb)
    return (len(ta & tb) / float(union)) if union else 0.0


def maximal_marginal_relevance(
    candidates: Sequence[RankedCandidate],
    top_k: int = 5,
    lambda_mult: float = 0.72,
) -> List[RankedCandidate]:
    """
    Re-order fused retrieval candidates via Maximal Marginal Relevance (MMR)
    to balance relevance against inter-chunk lexical redundancy:

        MMR(d) = lambda * norm_rel(d) - (1 - lambda) * max_{s in Selected} Jaccard(d, s)
    """
    if top_k <= 0 or not candidates:
        return []
    if not (0.0 <= lambda_mult <= 1.0):
        raise ValueError("lambda_mult must be in [0.0, 1.0]")

    pool = list(candidates)
    max_score = max((c.score for c in pool), default=1.0) or 1.0

    selected: List[RankedCandidate] = []
    remaining = pool[:]

    while remaining and len(selected) < top_k:
        best_idx = 0
        best_mmr = -1e9
        for idx, cand in enumerate(remaining):
            norm_rel = cand.score / max_score
            max_sim = (
                max(jaccard_similarity(cand.text_snippet, prev.text_snippet) for prev in selected)
                if selected
                else 0.0
            )
            mmr_score = (lambda_mult * norm_rel) - ((1.0 - lambda_mult) * max_sim)
            if mmr_score > best_mmr:
                best_mmr = mmr_score
                best_idx = idx
        selected.append(remaining.pop(best_idx))

    return selected

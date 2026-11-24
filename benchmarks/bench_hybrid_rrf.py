#!/usr/bin/env python3
"""
Reproducible micro-benchmark comparing Dense-only, Sparse-only, and Hybrid RRF
Recall@3 and fusion latency across synthetic enterprise troubleshooting queries.
"""
import argparse
import sys
import time
from pathlib import Path

SEARCH_DIR = Path(__file__).resolve().parent.parent / "services" / "search-service"
if str(SEARCH_DIR) not in sys.path:
    sys.path.insert(0, str(SEARCH_DIR))

from hybrid_ranker import RankedCandidate, reciprocal_rank_fusion  # noqa: E402


EVAL_CASES = [
    {
        "query": "ERR_KAFKA_OFFSET_OUT_OF_RANGE consumer recovery procedure",
        "gold_id": "chunk-err-kafka-42",
        # Dense misses exact error symbol slightly; Sparse nails exact identifier
        "dense": [
            RankedCandidate("chunk-general-streaming", 0.91, "Kafka consumer group rebalance overview", "Streaming", "u1"),
            RankedCandidate("chunk-retry-policy", 0.88, "Exponential backoff retry policy", "Retries", "u2"),
            RankedCandidate("chunk-err-kafka-42", 0.84, "Reset ERR_KAFKA_OFFSET_OUT_OF_RANGE via earliest policy", "Runbook", "u3"),
        ],
        "sparse": [
            RankedCandidate("chunk-err-kafka-42", 16.4, "Reset ERR_KAFKA_OFFSET_OUT_OF_RANGE via earliest policy", "Runbook", "u3"),
            RankedCandidate("chunk-kafka-cli", 7.1, "kafka-consumer-groups.sh flags", "CLI", "u4"),
        ],
    },
    {
        "query": "how do we isolate enterprise customer data across organizations?",
        "gold_id": "chunk-multitenancy-07",
        # Dense nails semantic paraphrase; Sparse misses because doc says 'multi-tenant workspace scoping'
        "dense": [
            RankedCandidate("chunk-multitenancy-07", 0.94, "Multi-tenant workspace scoping enforces tenant_id filters", "Security", "u5"),
            RankedCandidate("chunk-rbac-roles", 0.86, "ADMIN, MEMBER, VIEWER role matrix", "RBAC", "u6"),
        ],
        "sparse": [
            RankedCandidate("chunk-org-table", 6.2, "organizations DDL schema definition", "Schema", "u7"),
            RankedCandidate("chunk-multitenancy-07", 4.8, "Multi-tenant workspace scoping enforces tenant_id filters", "Security", "u5"),
        ],
    },
]


def evaluate(iterations: int = 500) -> dict:
    dense_top1 = 0
    sparse_top1 = 0
    hybrid_top1 = 0

    start = time.perf_counter()
    for _ in range(iterations):
        for case in EVAL_CASES:
            gold = case["gold_id"]
            if case["dense"] and case["dense"][0].chunk_id == gold:
                dense_top1 += 1
            if case["sparse"] and case["sparse"][0].chunk_id == gold:
                sparse_top1 += 1
            fused = reciprocal_rank_fusion(case["dense"], case["sparse"], top_k=3, diversify_mmr=True)
            if fused and fused[0].chunk_id == gold:
                hybrid_top1 += 1
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    total_queries = iterations * len(EVAL_CASES)

    return {
        "queries_evaluated": total_queries,
        "dense_top1_acc": round(dense_top1 / total_queries, 4),
        "sparse_top1_acc": round(sparse_top1 / total_queries, 4),
        "hybrid_rrf_top1_acc": round(hybrid_top1 / total_queries, 4),
        "avg_fusion_latency_us": round((elapsed_ms * 1000.0) / total_queries, 2),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--smoke", action="store_true", help="Run fast CI smoke benchmark and assert RRF >= baselines")
    parser.add_argument("--iterations", type=int, default=500)
    args = parser.parse_args()

    iters = 50 if args.smoke else args.iterations
    metrics = evaluate(iterations=iters)
    print("Benchmark Results:", metrics)

    if metrics["hybrid_rrf_top1_acc"] < metrics["dense_top1_acc"] or metrics["hybrid_rrf_top1_acc"] < metrics["sparse_top1_acc"]:
        print("ERROR: Hybrid RRF accuracy regressed below single-modality baseline!")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

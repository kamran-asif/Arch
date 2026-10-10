from collections import deque
import math
import threading
from typing import Deque, Dict, List


class TelemetryAggregator:
    """Thread-safe sliding-window latency percentile & token/cache counter aggregator."""

    def __init__(self, window_size: int = 1000):
        if window_size <= 0:
            raise ValueError("window_size must be positive")
        self._lock = threading.Lock()
        self._latencies_ms: Deque[float] = deque(maxlen=window_size)
        self._events_total: int = 0
        self._cache_hits_total: int = 0
        self._cache_misses_total: int = 0
        self._tokens_by_tenant: Dict[str, int] = {}

    def record_event(self, payload: Dict) -> None:
        latency = payload.get("latency_ms")
        tenant = str(payload.get("tenant_id") or "default")
        tokens = int(payload.get("tokens_used") or 0)
        cache_hit = payload.get("cache_hit")

        with self._lock:
            self._events_total += 1
            if latency is not None:
                self._latencies_ms.append(max(0.0, float(latency)))
            if tokens > 0:
                self._tokens_by_tenant[tenant] = self._tokens_by_tenant.get(tenant, 0) + tokens
            if cache_hit is True:
                self._cache_hits_total += 1
            elif cache_hit is False:
                self._cache_misses_total += 1

    @staticmethod
    def _percentile(sorted_vals: List[float], pct: float) -> float:
        if not sorted_vals:
            return 0.0
        idx = max(0, min(len(sorted_vals) - 1, math.ceil((pct / 100.0) * len(sorted_vals)) - 1))
        return round(sorted_vals[idx], 3)

    def snapshot(self) -> Dict:
        with self._lock:
            samples = sorted(self._latencies_ms)
            total_cache = self._cache_hits_total + self._cache_misses_total
            hit_ratio = (self._cache_hits_total / total_cache) if total_cache > 0 else 0.0
            return {
                "events_total": self._events_total,
                "sample_count": len(samples),
                "p50_latency_ms": self._percentile(samples, 50),
                "p95_latency_ms": self._percentile(samples, 95),
                "p99_latency_ms": self._percentile(samples, 99),
                "cache_hits_total": self._cache_hits_total,
                "cache_misses_total": self._cache_misses_total,
                "cache_hit_ratio": round(hit_ratio, 4),
                "tokens_by_tenant": dict(self._tokens_by_tenant),
            }

    def render_prometheus(self) -> str:
        snap = self.snapshot()
        lines = [
            "# HELP arch_rag_events_total Total telemetry events ingested from Kafka.",
            "# TYPE arch_rag_events_total counter",
            f"arch_rag_events_total {snap['events_total']}",
            "# HELP arch_rag_query_latency_ms Sliding-window RAG query latency quantiles in milliseconds.",
            "# TYPE arch_rag_query_latency_ms gauge",
            f'arch_rag_query_latency_ms{{quantile="0.50"}} {snap["p50_latency_ms"]}',
            f'arch_rag_query_latency_ms{{quantile="0.95"}} {snap["p95_latency_ms"]}',
            f'arch_rag_query_latency_ms{{quantile="0.99"}} {snap["p99_latency_ms"]}',
            "# HELP arch_rag_cache_hit_ratio Ratio of Redis hybrid search cache hits.",
            "# TYPE arch_rag_cache_hit_ratio gauge",
            f"arch_rag_cache_hit_ratio {snap['cache_hit_ratio']}",
            "# HELP arch_rag_tokens_total Total LLM tokens consumed per tenant.",
            "# TYPE arch_rag_tokens_total counter",
        ]
        for tenant, count in sorted(snap["tokens_by_tenant"].items()):
            lines.append(f'arch_rag_tokens_total{{tenant_id="{tenant}"}} {count}')
        return "\n".join(lines) + "\n"

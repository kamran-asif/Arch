import sys
from pathlib import Path

ANALYTICS_DIR = Path(__file__).resolve().parent.parent / "services" / "analytics-service"
if str(ANALYTICS_DIR) not in sys.path:
    sys.path.insert(0, str(ANALYTICS_DIR))

from aggregator import TelemetryAggregator  # noqa: E402


def test_telemetry_percentiles_and_cache_hit_ratio():
    agg = TelemetryAggregator(window_size=100)
    for ms in range(1, 101):
        agg.record_event(
            {
                "latency_ms": float(ms),
                "tenant_id": "org-acme",
                "tokens_used": 10,
                "cache_hit": ms <= 80,
            }
        )

    snap = agg.snapshot()
    assert snap["events_total"] == 100
    assert snap["p50_latency_ms"] == 50.0
    assert snap["p95_latency_ms"] == 95.0
    assert snap["p99_latency_ms"] == 99.0
    assert snap["cache_hit_ratio"] == 0.8
    assert snap["tokens_by_tenant"]["org-acme"] == 1000


def test_prometheus_exposition_format():
    agg = TelemetryAggregator(window_size=10)
    agg.record_event({"latency_ms": 12.5, "tenant_id": "tenant-alpha", "tokens_used": 240, "cache_hit": True})
    prom = agg.render_prometheus()

    assert 'arch_rag_query_latency_ms{quantile="0.99"} 12.5' in prom
    assert 'arch_rag_tokens_total{tenant_id="tenant-alpha"} 240' in prom
    assert "arch_rag_cache_hit_ratio 1.0" in prom

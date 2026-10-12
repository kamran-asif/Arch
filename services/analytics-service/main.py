from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import logging
import os
import sys
import threading
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

from aggregator import TelemetryAggregator  # noqa: E402

try:
    from kafka import KafkaConsumer
except ImportError:  # pragma: no cover
    KafkaConsumer = None

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("AnalyticsService")

AUDIT_TOPIC = os.environ.get("KAFKA_AUDIT_TOPIC", "user.activity.audit")
KAFKA_BROKERS = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
METRICS_PORT = int(os.environ.get("ANALYTICS_METRICS_PORT", "9102"))

GLOBAL_AGGREGATOR = TelemetryAggregator(window_size=2000)


def make_metrics_handler(agg: TelemetryAggregator):
    class MetricsHandler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            if self.path == "/healthz":
                body = json.dumps({"status": "ok"}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(body)
                return

            if self.path == "/metrics":
                body = agg.render_prometheus().encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
                self.end_headers()
                self.wfile.write(body)
                return

            self.send_response(404)
            self.end_headers()

        def log_message(self, fmt, *args):  # pragma: no cover
            return

    return MetricsHandler


def start_metrics_http_server(port: int = METRICS_PORT, agg: TelemetryAggregator = GLOBAL_AGGREGATOR) -> HTTPServer:
    server = HTTPServer(("0.0.0.0", port), make_metrics_handler(agg))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    logger.info("Analytics Prometheus /metrics endpoint listening on port %d", port)
    return server


def start_analytics_consumer(agg: TelemetryAggregator = GLOBAL_AGGREGATOR):
    start_metrics_http_server(METRICS_PORT, agg)
    if KafkaConsumer is None:
        logger.warning("kafka-python not installed; serving HTTP /metrics only.")
        return

    logger.info("Analytics Service consuming Kafka stream '%s'", AUDIT_TOPIC)
    try:
        consumer = KafkaConsumer(
            AUDIT_TOPIC,
            bootstrap_servers=KAFKA_BROKERS,
            value_deserializer=lambda m: json.loads(m.decode("utf-8")),
        )
        for msg in consumer:
            if isinstance(msg.value, dict):
                agg.record_event(msg.value)
    except Exception as exc:
        logger.warning("Analytics Kafka consumer stopped: %s", exc)


if __name__ == "__main__":
    start_analytics_consumer()

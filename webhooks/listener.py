import hashlib
import hmac
import json
import logging
import os
import time
import uuid
from typing import Optional, Tuple

try:
    from flask import Flask, jsonify, request
except ImportError:  # pragma: no cover - allows importing verify_webhook_signature without Flask
    Flask = jsonify = request = None

try:
    from kafka import KafkaProducer
except ImportError:  # pragma: no cover - optional when running lightweight unit tests
    KafkaProducer = None

app = Flask(__name__) if Flask is not None else None
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("WebhookListener")

SUPPORTED_SOURCES = {"github", "slack", "jira", "notion", "gdrive"}
KAFKA_BOOTSTRAP_SERVERS = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
KAFKA_RAW_TOPIC = os.environ.get("KAFKA_WEBHOOK_TOPIC", "webhook.events.raw")

producer = None
if KafkaProducer is not None and os.environ.get("DISABLE_KAFKA_ON_IMPORT") != "1":
    try:
        producer = KafkaProducer(
            bootstrap_servers=KAFKA_BOOTSTRAP_SERVERS,
            value_serializer=lambda v: json.dumps(v).encode("utf-8"),
        )
    except Exception as exc:
        logger.warning("Kafka broker unavailable at startup (%s); running in degraded buffer mode.", exc)
        producer = None


def verify_webhook_signature(source: str, raw_body: bytes, headers: dict) -> Tuple[bool, Optional[str]]:
    """
    Verify provider HMAC-SHA256 webhook signatures when a signing secret is configured.
    Supports GitHub (X-Hub-Signature-256) and Slack (v0=<hmac> with X-Slack-Request-Timestamp).
    """
    secret_env = f"{source.upper()}_WEBHOOK_SECRET"
    secret = os.environ.get(secret_env, "").strip()
    if not secret:
        return True, None

    if source == "github":
        sig_header = headers.get("X-Hub-Signature-256") or headers.get("x-hub-signature-256")
        if not sig_header or not sig_header.startswith("sha256="):
            return False, "missing X-Hub-Signature-256 header"
        expected = "sha256=" + hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, sig_header):
            return False, "invalid GitHub HMAC-SHA256 signature"
        return True, None

    if source == "slack":
        timestamp = headers.get("X-Slack-Request-Timestamp") or headers.get("x-slack-request-timestamp")
        sig_header = headers.get("X-Slack-Signature") or headers.get("x-slack-signature")
        if not timestamp or not sig_header:
            return False, "missing Slack signature headers"
        try:
            if abs(time.time() - int(timestamp)) > 300:
                return False, "stale Slack webhook timestamp (>300s)"
        except ValueError:
            return False, "malformed Slack timestamp"
        basestring = f"v0:{timestamp}:{raw_body.decode('utf-8', errors='replace')}".encode("utf-8")
        expected = "v0=" + hmac.new(secret.encode("utf-8"), basestring, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, sig_header):
            return False, "invalid Slack HMAC-SHA256 signature"
        return True, None

    generic_sig = headers.get("X-Webhook-Signature") or headers.get("x-webhook-signature")
    if not generic_sig:
        return False, "missing X-Webhook-Signature header"
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, generic_sig):
        return False, "invalid webhook HMAC signature"
    return True, None


def _register_routes(flask_app):
    @flask_app.route("/healthz", methods=["GET"])
    def healthz():
        return jsonify({"status": "ok", "kafka_connected": producer is not None}), 200

    @flask_app.route("/api/webhooks/<source>", methods=["POST"])
    def handle_webhook(source: str):
        normalized_source = source.lower().strip()
        if normalized_source not in SUPPORTED_SOURCES:
            return jsonify({"error": f"unsupported webhook source '{source}'"}), 400

        raw_body = request.get_data() or b"{}"
        headers = dict(request.headers)

        ok, reason = verify_webhook_signature(normalized_source, raw_body, headers)
        if not ok:
            logger.warning("Rejected %s webhook: %s", normalized_source, reason)
            return jsonify({"error": reason}), 401

        payload = request.get_json(silent=True)
        if payload is None:
            return jsonify({"error": "malformed JSON payload"}), 400

        delivery_id = (
            headers.get("X-GitHub-Delivery")
            or headers.get("X-Slack-Event-Id")
            or payload.get("event_id")
            or f"evt_{uuid.uuid4().hex}"
        )

        event_data = {
            "event_id": delivery_id,
            "source": normalized_source,
            "received_at": int(time.time()),
            "payload": payload,
        }

        if producer is not None:
            producer.send(KAFKA_RAW_TOPIC, key=delivery_id.encode("utf-8"), value=event_data)
            logger.info("Published %s event %s to Kafka topic '%s'", normalized_source, delivery_id, KAFKA_RAW_TOPIC)

        return jsonify({"status": "ACCEPTED", "source": normalized_source, "event_id": delivery_id}), 202


if app is not None:
    _register_routes(app)


if __name__ == "__main__":
    port = int(os.environ.get("WEBHOOK_PORT", "8080"))
    logger.info("Webhook Listener running on port %d", port)
    app.run(host="0.0.0.0", port=port)

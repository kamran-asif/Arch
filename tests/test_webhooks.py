import hashlib
import hmac
import importlib.util
import json
import os
import time
from pathlib import Path

import pytest

os.environ["DISABLE_KAFKA_ON_IMPORT"] = "1"

LISTENER_PATH = Path(__file__).resolve().parent.parent / "webhooks" / "listener.py"
spec = importlib.util.spec_from_file_location("webhook_listener", LISTENER_PATH)
listener = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(listener)


def test_github_hmac_signature_helper(monkeypatch):
    secret = "gh-super-secret-key"
    monkeypatch.setenv("GITHUB_WEBHOOK_SECRET", secret)
    body = json.dumps({"repository": "kamran-asif/Arch", "ref": "refs/heads/main"}).encode("utf-8")
    valid_sig = "sha256=" + hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

    ok_bad, reason_bad = listener.verify_webhook_signature("github", body, {"X-Hub-Signature-256": "sha256=deadbeef"})
    assert not ok_bad
    assert "invalid" in (reason_bad or "")

    ok_good, reason_good = listener.verify_webhook_signature("github", body, {"X-Hub-Signature-256": valid_sig})
    assert ok_good
    assert reason_good is None


def test_slack_replay_window_helper(monkeypatch):
    secret = "slack-signing-secret"
    monkeypatch.setenv("SLACK_WEBHOOK_SECRET", secret)
    stale_ts = str(int(time.time()) - 900)
    body = b'{"type":"event_callback"}'
    base = f"v0:{stale_ts}:{body.decode('utf-8')}".encode("utf-8")
    sig = "v0=" + hmac.new(secret.encode("utf-8"), base, hashlib.sha256).hexdigest()

    ok, reason = listener.verify_webhook_signature(
        "slack",
        body,
        {"X-Slack-Request-Timestamp": stale_ts, "X-Slack-Signature": sig},
    )
    assert not ok
    assert "stale" in (reason or "")


@pytest.mark.skipif(listener.app is None, reason="Flask not installed in local environment")
def test_flask_webhook_routes(monkeypatch):
    secret = "gh-route-secret"
    monkeypatch.setenv("GITHUB_WEBHOOK_SECRET", secret)
    client = listener.app.test_client()

    assert client.get("/healthz").status_code == 200
    assert client.post("/api/webhooks/bitbucket", json={"x": 1}).status_code == 400

    body = b'{"action":"opened"}'
    valid_sig = "sha256=" + hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    resp = client.post(
        "/api/webhooks/github",
        data=body,
        content_type="application/json",
        headers={"X-Hub-Signature-256": valid_sig, "X-GitHub-Delivery": "deliv_101"},
    )
    assert resp.status_code == 202
    assert resp.get_json()["event_id"] == "deliv_101"

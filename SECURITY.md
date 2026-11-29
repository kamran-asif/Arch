# Security Policy

## Authentication & Multi-Tenant Isolation
- **Webhook Ingress (`webhooks/listener.py`)**: Enforces HMAC-SHA256 signature verification (`X-Hub-Signature-256` for GitHub, `X-Slack-Signature` with a 300-second replay window for Slack) and suppresses duplicate delivery IDs via a bounded LRU ledger backed by `webhook_deliveries` (`UNIQUE (source, delivery_id)`).
- **JWT & RBAC (`services/auth-service`, `services/user-service`)**: Validates HS256 signatures with constant-time `crypto.timingSafeEqual`, checks `exp` claims, and enforces strict `organization_id` tenant scoping across workspace queries.
- **Upload Hardening (`services/document-service`)**: Strips directory traversal segments (`../`, null bytes) and restricts S3 pre-signed PUT URLs to an explicit MIME allowlist.
- **LLM Safety Guardrails (`services/ai-orchestrator/guardrails.py`)**: Screens incoming queries for prompt-injection / system-prompt exfiltration patterns before invoking retrieval and verifies inline citation grounding (`[k]`).

## Reporting a Vulnerability
Please report security issues privately via GitHub Security Advisories on `kamran-asif/Arch` rather than opening a public issue.

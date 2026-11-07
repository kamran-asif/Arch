-- Migration 002: Durable Webhook Delivery Idempotency Ledger & Composite Tenant Indexes

CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source          VARCHAR(32) NOT NULL,
    delivery_id     VARCHAR(128) NOT NULL,
    payload_sha256  CHAR(64) NOT NULL,
    received_at     TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_webhook_source_delivery UNIQUE (source, delivery_id)
);

CREATE INDEX IF NOT EXISTS idx_documents_workspace_status
    ON documents (workspace_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
    ON chat_messages (session_id, created_at DESC);

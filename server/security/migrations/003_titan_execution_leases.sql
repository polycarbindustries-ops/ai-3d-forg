-- Durable execution leases and cross-instance cancellation requests.
CREATE TABLE IF NOT EXISTS titan_execution_leases (
 id UUID PRIMARY KEY,
 grant_id UUID NOT NULL REFERENCES titan_permission_grants(id),
 instance_id VARCHAR(160) NOT NULL,
 state VARCHAR(16) NOT NULL CHECK (state IN ('active','finished','cancelled','failed')),
 cancel_requested BOOLEAN NOT NULL DEFAULT FALSE,
 created_at BIGINT NOT NULL,
 heartbeat_at BIGINT NOT NULL,
 finished_at BIGINT NULL
);
CREATE INDEX IF NOT EXISTS titan_execution_active_idx
 ON titan_execution_leases (state, heartbeat_at) WHERE state='active';
CREATE INDEX IF NOT EXISTS titan_execution_grant_idx ON titan_execution_leases (grant_id, created_at DESC);

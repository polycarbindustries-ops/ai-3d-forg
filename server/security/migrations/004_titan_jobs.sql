-- Durable jobs. Apply after migrations 001-003.
CREATE TABLE IF NOT EXISTS titan_jobs (
 id UUID PRIMARY KEY,
 job_type VARCHAR(120) NOT NULL,
 payload JSONB NOT NULL,
 state VARCHAR(16) NOT NULL CHECK (state IN ('queued','running','retry_wait','succeeded','failed','cancelled')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
 max_attempts INTEGER NOT NULL CHECK (max_attempts BETWEEN 1 AND 10),
 available_at BIGINT NOT NULL,
 idempotency_key VARCHAR(200) NULL,
 lease_owner VARCHAR(160) NULL,
 lease_expires_at BIGINT NULL,
 cancel_requested BOOLEAN NOT NULL DEFAULT FALSE,
 result JSONB NULL,
 error VARCHAR(1000) NULL,
 created_at BIGINT NOT NULL,
 updated_at BIGINT NOT NULL,
 CHECK ((state='running' AND lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL)
     OR (state<>'running' AND lease_owner IS NULL AND lease_expires_at IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS titan_jobs_idempotency_unique
 ON titan_jobs (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS titan_jobs_claim_idx
 ON titan_jobs (state, available_at, created_at) WHERE state IN ('queued','retry_wait');
CREATE INDEX IF NOT EXISTS titan_jobs_expired_lease_idx
 ON titan_jobs (lease_expires_at) WHERE state='running';

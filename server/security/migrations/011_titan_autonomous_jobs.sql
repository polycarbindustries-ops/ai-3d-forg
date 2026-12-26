CREATE TABLE IF NOT EXISTS titan_autonomous_jobs (
  id UUID PRIMARY KEY,
  owner_key_hash CHAR(64) NOT NULL,
  idempotency_key VARCHAR(120) NOT NULL,
  task_type VARCHAR(80) NOT NULL,
  payload_json JSONB NOT NULL,
  result_json JSONB,
  state TEXT NOT NULL CHECK (state IN ('queued','running','completed','failed','cancelled','blocked')),
  priority SMALLINT NOT NULL DEFAULT 0 CHECK (priority BETWEEN -10 AND 10),
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts SMALLINT NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 3),
  worker_id VARCHAR(120),
  lease_expires_at TIMESTAMPTZ,
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  last_error_code VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_key_hash, idempotency_key),
  CHECK (expires_at > created_at),
  CHECK ((state = 'running') = (worker_id IS NOT NULL AND lease_expires_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS titan_autonomous_jobs_claim_idx
  ON titan_autonomous_jobs (state, priority DESC, available_at, created_at);
CREATE INDEX IF NOT EXISTS titan_autonomous_jobs_owner_idx
  ON titan_autonomous_jobs (owner_key_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS titan_autonomous_jobs_expiry_idx
  ON titan_autonomous_jobs (expires_at);

-- Apply once to the explicitly selected PostgreSQL database.
-- Keep token IDs only; never store bearer tokens or signing keys.
CREATE TABLE IF NOT EXISTS titan_revoked_tokens (
  token_id VARCHAR(200) PRIMARY KEY,
  expires_at BIGINT NOT NULL CHECK (expires_at > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS titan_revoked_tokens_expires_at_idx
  ON titan_revoked_tokens (expires_at);

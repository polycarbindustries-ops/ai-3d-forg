CREATE TABLE IF NOT EXISTS titan_rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  window_start BIGINT NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count >= 0),
  expires_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS titan_rate_limit_buckets_expiry_idx
  ON titan_rate_limit_buckets (expires_at);

CREATE TABLE IF NOT EXISTS titan_market_research_history (
  id UUID PRIMARY KEY,
  owner_key_hash CHAR(64) NOT NULL,
  request_id UUID NOT NULL UNIQUE,
  query_text TEXT NOT NULL CHECK (char_length(query_text) BETWEEN 2 AND 100),
  report_json JSONB NOT NULL,
  source_ids TEXT[] NOT NULL DEFAULT '{}',
  evidence_level TEXT NOT NULL CHECK (evidence_level IN ('low','medium','high','unknown')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS titan_market_research_owner_created_idx
  ON titan_market_research_history (owner_key_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS titan_market_research_expiry_idx
  ON titan_market_research_history (expires_at);

CREATE TABLE IF NOT EXISTS titan_market_research_quota (
  owner_key_hash CHAR(64) NOT NULL,
  window_start BIGINT NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_key_hash, window_start)
);
CREATE INDEX IF NOT EXISTS titan_market_research_quota_window_idx
  ON titan_market_research_quota (window_start);

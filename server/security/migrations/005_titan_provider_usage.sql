CREATE TABLE IF NOT EXISTS titan_provider_budgets (
  provider_id TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  max_requests BIGINT NOT NULL DEFAULT 0 CHECK (max_requests >= 0),
  max_tokens BIGINT NOT NULL DEFAULT 0 CHECK (max_tokens >= 0),
  max_cost_micro_usd BIGINT NOT NULL DEFAULT 0 CHECK (max_cost_micro_usd >= 0),
  input_rate_micro_usd_per_million BIGINT NOT NULL DEFAULT 0 CHECK (input_rate_micro_usd_per_million >= 0),
  output_rate_micro_usd_per_million BIGINT NOT NULL DEFAULT 0 CHECK (output_rate_micro_usd_per_million >= 0),
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS titan_provider_usage (
  reservation_id UUID PRIMARY KEY,
  request_id TEXT NOT NULL,
  provider_id TEXT NOT NULL REFERENCES titan_provider_budgets(provider_id),
  status TEXT NOT NULL CHECK (status IN ('reserved','settled','released')),
  reserved_tokens BIGINT NOT NULL DEFAULT 0,
  reserved_cost_micro_usd BIGINT NOT NULL DEFAULT 0,
  input_tokens BIGINT NOT NULL DEFAULT 0,
  output_tokens BIGINT NOT NULL DEFAULT 0,
  actual_cost_micro_usd BIGINT NOT NULL DEFAULT 0,
  input_rate_micro_usd_per_million BIGINT NOT NULL DEFAULT 0,
  output_rate_micro_usd_per_million BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS titan_provider_usage_daily_idx
  ON titan_provider_usage(provider_id, created_at, status);
CREATE INDEX IF NOT EXISTS titan_provider_usage_request_idx
  ON titan_provider_usage(request_id);

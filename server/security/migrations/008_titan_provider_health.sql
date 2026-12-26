CREATE TABLE IF NOT EXISTS titan_provider_health (
  provider_id VARCHAR(64) PRIMARY KEY,
  status VARCHAR(16) NOT NULL CHECK (status IN ('unknown','healthy','degraded','unavailable')),
  checked_at BIGINT NOT NULL CHECK (checked_at >= 0),
  latency_ms BIGINT NULL CHECK (latency_ms IS NULL OR (latency_ms >= 0 AND latency_ms <= 3600000)),
  reason VARCHAR(120) NOT NULL DEFAULT 'unknown',
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0)
);

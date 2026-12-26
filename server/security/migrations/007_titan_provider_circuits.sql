-- Persistent cross-instance provider circuit-breaker state.
CREATE TABLE IF NOT EXISTS titan_provider_circuits (
  provider_id TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0 CHECK (failures >= 0 AND failures <= 1000000),
  open_until BIGINT NOT NULL DEFAULT 0 CHECK (open_until >= 0),
  updated_at BIGINT NOT NULL
);

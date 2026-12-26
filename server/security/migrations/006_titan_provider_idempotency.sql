-- Task 21: prevent duplicate provider inference reservations for the same caller request.
CREATE UNIQUE INDEX IF NOT EXISTS titan_provider_usage_provider_request_uidx
  ON titan_provider_usage(provider_id, request_id);

-- Supports owner review of old reservations without automatically releasing
-- work that may still be executing at an external provider.
CREATE INDEX IF NOT EXISTS titan_provider_usage_stale_reservations_idx
  ON titan_provider_usage(provider_id, created_at)
  WHERE status = 'reserved';

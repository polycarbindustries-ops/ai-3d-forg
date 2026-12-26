# TITAN BRAIN V50 — Task 46: Distributed Rate Limits & Execution Capacity

Date: 2026-12-26
Branch: `titan-v50/task-46-distributed-rate-limits`

## Objective
Add shared API request-rate limits and a global concurrent-execution ceiling that work across multiple backend instances. Preserve owner authentication, exact route scopes, emergency stop, and fail-closed configuration options.

## Changes
- Added migration `009_titan_rate_limits.sql` for shared PostgreSQL fixed-window buckets.
- Added `server/security/postgresRateLimiter.js`; atomic UPSERT counters avoid per-process-only limits. Identifiers are SHA-256 hashed before storage.
- Integrated rate limiting into protected owner API access:
  - Per source address: 120 requests/minute.
  - Owner model generation: 8 requests/minute.
  - Owner agent planning: 30 requests/minute.
  - Owner model downloads: 120 requests/minute.
  - Other owner/admin operations: 60 requests/minute.
- Rate-limit store errors return 503; configured limits return 429.
- Distributed rate limiting can be required using `TITAN_REQUIRE_DISTRIBUTED_RATE_LIMITS=true`; missing PostgreSQL rate limiter configuration then prevents protected route configuration from becoming active.
- PostgreSQL rate-limit store is enabled when `TITAN_DATABASE_URL` and a `TITAN_RATE_LIMIT_KEY_SECRET` of at least 16 characters are present.
- Added a global active-execution ceiling to PostgreSQL execution admission. Default is 8; configure with `TITAN_MAX_ACTIVE_EXECUTIONS` (bounded 1–1000). The shared emergency-state row lock serializes admissions before the active-count check.
- Added tests for fixed-window counters, identifier hashing, invalid policy, rate-limit failure behavior, fail-closed configuration, and shared concurrency caps.

## Operational requirements / limitations
- Apply migration 009 to the configured PostgreSQL database before requiring distributed rate limiting.
- Set `TITAN_RATE_LIMIT_KEY_SECRET` to a strong random secret in the backend environment; do not put it in source control or send it in chat.
- Set `TITAN_REQUIRE_DISTRIBUTED_RATE_LIMITS=true` only after the database migration and secret are configured, otherwise protected API access intentionally fails closed. Set `TITAN_REQUIRE_DISTRIBUTED_EXECUTION=true` when the global concurrency ceiling must be mandatory; without a configured PostgreSQL execution coordinator, protected execution then fails closed.
- Rate limits are fixed-window, not sliding-window. Limits are conservative starting defaults and should be tuned from authorized operational telemetry.
- Source-address limits use the socket peer address, not untrusted `X-Forwarded-For`. Behind a reverse proxy this may aggregate users; trusted proxy-aware client identity requires a separately reviewed deployment configuration.
- Admin operations that call `requireOwner` are also rate-limited. Other public routes without owner auth are not covered by this owner-route limiter.
- This does not replace edge/WAF protection, DDoS mitigation, or database connection pool controls.
- No database migration was applied; no production environment was changed; no secret was created or stored; no merge or deployment was performed.

## Verification
Final GitHub Actions run: `51950017784` — success. All unit/integration tests passed and `npm run build` succeeded.

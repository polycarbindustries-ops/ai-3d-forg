# TITAN BRAIN V50 — Task 22: Explicit Provider Failover Policy

Date: 2026-12-26
Status: CI verified.

## Changes
- Router accepts a bounded explicit fallback transition allowlist of source provider, target provider and capability.
- Fallback is denied by default when no transition is configured.
- Every provider transition, including a candidate skipped because its budget is unavailable, must be explicitly allowlisted.
- Non-retryable errors continue to stop immediately; retryable failures may proceed only along the configured transition.
- Unknown providers, self-transitions and invalid capabilities are rejected during router construction.
- Tests cover default-deny, explicit allow, retryable failure, timeout, circuit breaker and invalid rules.

## Limits
- Allowlist is injected configuration, not yet managed through authenticated Owner UI or persisted in PostgreSQL.
- A fallback target must independently pass its own usage budget guard.
- No real provider calls, paid spend, production configuration, main merge or deployment.

## Verification
- Successful GitHub Actions run: `51931548786`.
- `npm install --no-audit --no-fund`: passed.
- `npm test`: 106/106 passed, 0 failed.
- `npm run build`: passed (Vite 7.3.8; 1.10 seconds).

# TITAN BRAIN V50 — Task 21: Idempotent Provider Reservations

Date: 2026-12-26
Status: CI verified on final implementation code.

## Changes
- Migration 006 adds a unique provider/request idempotency index and an index for pending-reservation review.
- Usage meter checks for an existing reservation with the same provider/request ID and denies duplicate work.
- Insert uses ON CONFLICT DO NOTHING as a second concurrency-safe guard.
- AI router accepts a caller-supplied bounded idempotency key and derives a provider-scoped request ID.
- Owner-only stale reservation review endpoint: GET /api/admin/providers/:providerId/reservations/stale?olderThanMs=...
- Stale reservations are surfaced for review, not automatically released. This avoids freeing budget while an external provider request may still be running.

## Limits
- Migration 006 must be applied after migration 005.
- Callers must reuse the same requestId to get idempotency across retries; default-generated IDs only protect a single invocation.
- Stale reservations require owner review. There is no automatic release or provider-side cancellation because execution status cannot be reliably inferred from age alone.
- No real database, external provider calls, paid spend, Render changes, secrets, main merge or deployment.

## Verification
- Successful GitHub Actions run: `51931342036`.
- `npm install --no-audit --no-fund`: passed.
- `npm test`: 104/104 passed, 0 failed.
- `npm run build`: passed (Vite 7.3.8; 1.24 seconds).
- Final tested code commit: `0e0d0524257601b431cc9827596cbe75719e44a1`.

# TITAN BRAIN V50 — Task 23: Persistent Provider Circuit Breaker

Date: 2026-12-26
Status: CI verified on final implementation code.

## Changes
- Added PostgreSQL circuit-breaker store with persistent failure counts, open-until cooldown timestamps, reset-on-success and bounded state listing.
- Failure updates use a transaction and row lock so concurrent instances serialize state increments.
- Added migration 007 for the provider circuit table.
- AI router can receive a circuitBreakerStore adapter, consult persistent open state before provider use, persist retryable/non-retryable provider failures, and reset state after successful calls.
- Tests cover threshold opening, cooldown expiry, success reset, validation, router admission and state transitions.

## Limits
- The store is an injected adapter; server runtime does not yet provision/connect it automatically. Production wiring requires an authorized PostgreSQL pool and migration 007.
- If persistent store reads or writes fail, the router request fails closed rather than silently falling back to process-local state.
- Circuit state is provider-wide, not per-model or per-capability.
- No live database, real provider calls, paid inference, secrets, Render changes, main merge or deployment.

## Verification
- Successful GitHub Actions run: `51932137663`.
- `npm install --no-audit --no-fund`: passed.
- `npm test`: 112/112 passed, 0 failed.
- `npm run build`: passed (Vite 7.3.8; 913 ms).
- Final tested code commit: `b60e699c94f8ee57388900dd67dd646aebb66c7b`.

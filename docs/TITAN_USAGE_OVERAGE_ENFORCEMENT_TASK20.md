# TITAN BRAIN V50 — Task 20: Actual Usage Overage Enforcement

Date: 2026-12-26
Status: CI verified on final implementation code.

## Changes
- Budget reservation totals now use actual input/output tokens and actual cost for settled rows, while still counting reserved estimates for in-flight rows.
- Settlement locks the provider budget row first, then the reservation row, matching reservation lock order.
- After recording actual provider usage, settlement recomputes daily settled totals against request, token and micro-USD caps.
- If actual usage exceeds any configured cap, the provider budget is automatically disabled in the same transaction.
- Router accepts the explicit settlement result and exposes providerSuspended to the caller.
- Failed settlement remains fail-closed and prevents provider fallback after inference has already completed.
- Deterministic fake PostgreSQL and mock-fetch tests cover overage, suspension, future denial and actual-usage accounting.

## Limits
- Suspension stops future reservations, not already-running external provider requests.
- Provider-reported usage is only as accurate as the provider response metadata. When absent, router uses conservative local estimates.
- This does not retroactively prevent a single request from exceeding a cap if provider actual usage is greater than the reserved estimate; it records the overage and disables future use.
- No live DB, provider calls, paid spend, secrets, Render config, main merge or deployment.

## Verification
- Successful GitHub Actions run: `51930897199`.
- `npm install --no-audit --no-fund`: passed.
- `npm test`: 100/100 passed, 0 failed.
- `npm run build`: passed (Vite 7.3.8; 1.22 seconds).
- Successful code commit: `5f146eb6465acbec3cd2e18a3a41dcb7191765ef`.

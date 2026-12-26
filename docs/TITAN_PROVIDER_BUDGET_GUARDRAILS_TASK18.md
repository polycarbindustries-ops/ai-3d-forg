# TITAN BRAIN V50 — Task 18: Provider Policy, Budget Guardrails & Usage Metering

Date: 2026-12-26
Status: CI verified on final implementation code.

## Branch
- Repository: polycarbindustries-ops/ai-3d-forg
- Branch: titan-v50/task-18-provider-budget-guardrails
- Base: titan-v50/task-17-multi-provider-ai-router

## Implementation
- Added PostgreSQL usage meter and migration 005.
- Provider budgets default disabled; missing budget or disabled provider is denied.
- Owner-controlled budget setter requires non-zero daily request, token and micro-USD caps to enable.
- Reserve budget transactionally before inference, using provider row FOR UPDATE to serialize concurrent reservations.
- Tracks reserved, settled and released usage with request id, token counts and estimated/actual micro-USD.
- Enforces per-provider daily request, token and cost caps; stores rate snapshots per reservation.
- Tests use a deterministic fake PostgreSQL pool. No external provider requests.

## Critical integration status
- Task 17 router now requires an injected usage guard before any provider request; missing guard blocks inference before network access.
- Each provider attempt must reserve budget before inference. Successful responses settle measured usage; failed attempts release reservations. If settlement fails after inference, the reservation is deliberately held and fallback is stopped to avoid unmetered duplicate calls.
- The guard interface is present in the router, but no production server route or authenticated Owner UI injects a live PostgreSQL meter yet. Therefore live provider inference remains unavailable through the existing application route.
- No budget row is provisioned or enabled by default. Migration must be applied before use.
- Budget setter must only be exposed behind owner authentication, explicit approval, audit, and emergency-stop checks in a later integration task.
- Estimated reservation uses conservative prompt chars/3 plus requested max output tokens. Provider token reports settle actual usage. A provider could return usage above the estimate; a later hardening task should reconcile overages against remaining caps and suspend the provider if actuals exceed limits.
- No production database, provider credentials, paid inference, spend, Render changes, main merge or deployment.

## Verification
- Successful GitHub Actions run: `51929855664` (run #4), job `provider-budget-guardrails-tests`.
- `npm install --no-audit --no-fund`: passed.
- `npm test`: 95/95 passed, 0 failed.
- `npm run build`: passed (Vite 7.3.8; 1.36 seconds).
- Successful run tested code commit `d988f418520445e2a7645ea59f8af397902dc219`; this documentation-only update follows that tested code commit.

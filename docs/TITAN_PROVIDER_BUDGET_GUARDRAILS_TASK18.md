# TITAN BRAIN V50 — Task 18: Provider Policy, Budget Guardrails & Usage Metering

Date: 2026-12-26
Status: Implementation drafted; CI verification pending.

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
- This task creates the durable policy/metering primitive. It is not yet wired to a live API route or authenticated Owner UI.
- The Task 17 router is not yet modified to require the meter; live provider calls must remain disabled until an authenticated owner approval flow injects a mandatory usage guard.
- No budget row is provisioned or enabled by default. Migration must be applied before use.
- Budget setter must only be exposed behind owner authentication, explicit approval, audit, and emergency-stop checks in a later integration task.
- Estimated reservation uses conservative prompt chars/3 plus requested max output tokens. Provider token reports settle actual usage. A provider could return usage above the estimate; a later hardening task should reconcile overages against remaining caps and suspend the provider if actuals exceed limits.
- No production database, provider credentials, paid inference, spend, Render changes, main merge or deployment.

## Verification
- Pending GitHub Actions run.

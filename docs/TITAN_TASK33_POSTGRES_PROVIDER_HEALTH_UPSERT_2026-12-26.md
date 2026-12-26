# TITAN BRAIN V50 — Task 33: PostgreSQL Provider Health Upsert Column Fix

Date: 2026-12-26
Branch: `titan-v50/task-33-postgres-health-upsert-column-fix`
Base: `titan-v50/task-32-monotonic-in-memory-provider-health`

## Goal
Correct the provider-health PostgreSQL upsert so it refers to the real snake_case database column, and add a regression test that catches invalid column-name drift.

## Finding
The upsert's INSERT column list uses `latency_ms`, but its conflict-update expression referred to `EXCLUDED.latencyMs`. PostgreSQL column identifiers are not automatically mapped from JavaScript camelCase names; the expression must use the actual database column name.

## Changes
- `server/security/postgresProviderHealthStore.js`: changed the update expression to `latency_ms=EXCLUDED.latency_ms`.
- `tests/unit/postgresProviderHealthStore.test.js`: fake pool now records executed SQL; added a regression assertion for the exact snake_case EXCLUDED reference and rejects the camelCase typo.
- Added isolated workflow `.github/workflows/task33-postgres-provider-health-upsert-tests.yml`.

## Verification
- Pending GitHub Actions workflow on this branch. Do not treat the task as complete until tests and build succeed.
- Test uses a fake pool and verifies generated SQL text; it is not a live PostgreSQL integration test.
- No production database was contacted and no migration was applied.

## Boundaries and limitations
- No secrets or credentials were read.
- No live provider probes or inference, paid services, external resource consumption, production database access, merge, or deployment.
- Existing timestamp monotonicity condition remains unchanged.

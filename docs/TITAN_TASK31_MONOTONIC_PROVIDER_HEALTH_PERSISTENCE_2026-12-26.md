# TITAN BRAIN V50 — Task 31: Monotonic Provider Health Persistence

Date: 2026-12-26
Branch: `titan-v50/task-31-monotonic-provider-health-persistence`
Base: `titan-v50/task-30-provider-health-clock-skew-guard`

## Goal
Prevent an older, delayed provider health result from overwriting a newer persisted snapshot.

## Changes
- `server/security/postgresProviderHealthStore.js`: the PostgreSQL upsert updates an existing provider row only when the incoming `checked_at` is greater than or equal to the stored timestamp.
- `tests/unit/postgresProviderHealthStore.test.js`: fake-pool behavior models the monotonic condition and a regression test confirms that a late older result cannot replace a newer healthy record.
- Added isolated workflow `.github/workflows/task31-monotonic-provider-health-persistence-tests.yml`.

## Verification
- GitHub Actions run `51938771815`: success.
- Final docs-head run `51938780370`: success.
- `npm test`: 145 passed, 0 failed, 0 skipped.
- `npm run build`: success (Vite warns that the 623.29 kB JavaScript chunk exceeds the 500 kB advisory threshold).
- Workflow steps for dependency installation, tests, and build all completed successfully.

## Boundaries and limitations
- This is an SQL-level persistence ordering guard; it does not prevent older results from temporarily overwriting in-memory monitor state.
- Equal timestamps are accepted; this guard orders records by `checked_at` only and does not resolve ties.
- No database migration was applied, no production database was accessed, and no secrets were read.
- No live provider probes or inference, paid services, merge, deployment, or production mutation.

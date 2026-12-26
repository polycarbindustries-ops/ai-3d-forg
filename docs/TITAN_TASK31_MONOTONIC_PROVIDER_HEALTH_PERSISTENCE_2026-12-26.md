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

## Boundaries
- This is an SQL-level persistence ordering guard; it does not add live provider probes or inference.
- No database migration is applied, no production database is accessed, and no secrets are read.
- Equal timestamps are accepted; this guard orders records by `checked_at` only and does not claim to resolve ties.
- No merge, deployment, or production mutation.

## Verification
Pending final branch-head GitHub Actions tests and build.

# TITAN BRAIN V50 — Task 32: Monotonic In-Memory Provider Health

Date: 2026-12-26
Branch: `titan-v50/task-32-monotonic-in-memory-provider-health`
Base: `titan-v50/task-31-monotonic-provider-health-persistence`

## Goal
Prevent a slow, earlier-started health probe from overwriting the result of a newer probe when concurrent checks target the same provider.

## Changes
- `server/agent/providerHealthMonitor.js`: maintains a per-provider check generation. Only the newest-started check may commit to in-memory state; stale completions return the current state instead of replacing it. Persistence failure handling is also guarded so a superseded check cannot downgrade newer in-memory state.
- `tests/unit/providerHealthMonitor.test.js`: adds an out-of-order completion regression test.
- Added isolated workflow `.github/workflows/task32-monotonic-in-memory-provider-health-tests.yml`.

## Verification
Pending GitHub Actions test and build results.

## Boundaries and limitations
- This guards in-memory commits within one monitor instance. Cross-process ordering continues to rely on the Task 31 PostgreSQL timestamp guard.
- No live provider probes or inference, paid services, database migration, production database access, secret reads, merge, or deployment.

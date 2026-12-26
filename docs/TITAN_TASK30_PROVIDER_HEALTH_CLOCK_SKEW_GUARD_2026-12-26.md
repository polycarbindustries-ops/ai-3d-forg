# TITAN BRAIN V50 — Task 30: Provider Health Clock-Skew Guard

Date: 2026-12-26
Branch: `titan-v50/task-30-provider-health-clock-skew-guard`
Base: `titan-v50/task-29-disabled-provider-probe-guard`

## Goal
Fail closed when a provider health timestamp is in the future relative to the monitor's current clock. A future-dated healthy snapshot must not satisfy the router's strict `require-healthy` policy.

## Changes
- `server/agent/providerHealthMonitor.js`
  - Detects a future `checkedAt` timestamp and immediately invalidates the cached healthy state.
  - Reports the record as `stale`, with reason `health_data_clock_skew`.
  - The invalidated record remains stale even after wall-clock time catches up; a new successful probe is required to restore healthy status.
  - This applies to restored snapshots and when the system clock moves backwards after a successful probe.
- `tests/unit/providerHealthMonitor.test.js`
  - Covers future persisted timestamps and backwards clock movement.
- Added isolated GitHub Actions workflow `.github/workflows/task30-provider-health-clock-skew-guard-tests.yml`.

## Security boundary
- No provider probes are started by this change.
- No provider inference, paid calls, secrets, database migration, production changes, merge, or deployment.
- Strict health gating continues to require the exact status `healthy`; `stale` is excluded.

## Verification
Final branch-head GitHub Actions run `51937990234` succeeded: 144/144 tests passed, 0 failed, and `npm run build` completed successfully. The run included the permanent-invalidation refinement and the Task 30 documentation commit.

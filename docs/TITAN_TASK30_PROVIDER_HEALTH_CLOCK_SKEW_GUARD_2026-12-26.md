# TITAN BRAIN V50 — Task 30: Provider Health Clock-Skew Guard

Date: 2026-12-26
Branch: `titan-v50/task-30-provider-health-clock-skew-guard`
Base: `titan-v50/task-29-disabled-provider-probe-guard`

## Goal
Fail closed when a provider health timestamp is in the future relative to the monitor's current clock. A future-dated healthy snapshot must not satisfy the router's strict `require-healthy` policy.

## Changes
- `server/agent/providerHealthMonitor.js`
  - Detects a future `checkedAt` timestamp.
  - Reports that health record as `stale`, with reason `health_data_clock_skew`.
  - This applies both to restored snapshots and when the system clock moves backwards after a successful probe.
- `tests/unit/providerHealthMonitor.test.js`
  - Covers future persisted timestamps and backwards clock movement.
- Added isolated GitHub Actions workflow `.github/workflows/task30-provider-health-clock-skew-guard-tests.yml`.

## Security boundary
- No provider probes are started by this change.
- No provider inference, paid calls, secrets, database migration, production changes, merge, or deployment.
- Strict health gating continues to require the exact status `healthy`; `stale` is excluded.

## Verification
Pending final-head GitHub Actions tests and build. Task is not complete until CI succeeds.

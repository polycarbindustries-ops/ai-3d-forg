# TITAN BRAIN V50 — Task 29: Disabled Provider Probe Guard

Date: 2026-12-26
Branch: `titan-v50/task-29-disabled-provider-probe-guard`
Base: `titan-v50/task-28-durable-provider-health`

## Goal
Ensure that a provider disabled in the health monitor configuration is never probed, including when an owner explicitly requests its ID or a previously persisted snapshot says it was healthy.

## Changes
- `server/agent/providerHealthMonitor.js`
  - Default `runChecks()` now selects enabled providers only.
  - Explicit selection of a disabled provider returns its current safe state with reason `provider_disabled`, without calling its probe adapter.
  - A restored healthy snapshot does not override the configured disabled state.
- `tests/unit/providerHealthMonitor.test.js`
  - Covers default selection, explicit disabled selection, restored healthy snapshots, and confirms disabled adapters are not invoked.
- Added isolated GitHub Actions workflow `.github/workflows/task29-disabled-provider-probe-guard-tests.yml`.

## Security boundary
- No scheduled probes, provider inference, paid API calls, secrets, database changes, production changes, merge, or deployment.
- Existing provider enablement in router remains separately enforced; health status is not authorization.
- No provider credentials or probe payloads are exposed.

## Verification
Pending final-head GitHub Actions run. Task is not complete until tests and build pass.

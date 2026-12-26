# TITAN BRAIN V50 — Task 34: Authoritative Provider Health Reconciliation

Date: 2026-12-26
Branch: `titan-v50/task-34-reconcile-authoritative-persisted-health`
Base: `titan-v50/task-33-postgres-health-upsert-column-fix`

## Goal
Keep a process-local provider health monitor aligned with the authoritative PostgreSQL row when a monotonic upsert rejects an older timestamp from another server instance.

## Changes
- `server/security/postgresProviderHealthStore.js`: PostgreSQL upsert now returns the accepted row with `RETURNING`; if the monotonic guard rejects the write, the store fetches and returns the current row for that provider. Missing reconciliation data fails closed.
- `server/agent/providerHealthMonitor.js`: after persistence, the monitor validates and adopts the returned authoritative record only if the same probe generation is still current. Existing stores that return no value retain backward-compatible behavior.
- Added tests for stale-upsert reconciliation and monitor adoption of the authoritative record.
- Added isolated workflow `.github/workflows/task34-authoritative-provider-health-reconciliation-tests.yml`.

## Verification
- Pending GitHub Actions. Task is not complete until tests and build pass.
- Tests use a fake PostgreSQL pool; no live database integration test was performed.

## Safety boundaries
- No secrets, live provider probes, inference, paid services, production database, migrations, merge, or deployment were used.

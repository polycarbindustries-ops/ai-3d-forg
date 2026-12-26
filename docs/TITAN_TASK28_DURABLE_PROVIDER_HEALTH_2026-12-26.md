# TITAN BRAIN V50 — Task 28: Durable Provider Health

Date: 2026-12-26
Branch: `titan-v50/task-28-durable-provider-health`
Base: `titan-v50/task-27-router-health-gating`

## Goal

Persist provider availability snapshots across backend restarts without adding automatic probes, enabling paid inference, or changing production database state.

## Changes

- `server/agent/providerHealthMonitor.js`
  - Adds optional `store.loadAll()` and `store.save(record)` adapter contract.
  - Adds explicit async `initialize()` to restore bounded snapshots for configured provider IDs only.
  - Persists manually-triggered probe results.
  - Rejects malformed/unconfigured persisted records and limits record fields.
  - If snapshot persistence fails after a probe, marks that provider `unavailable` with `health_persistence_failed`; strict router health gating therefore fails closed.
  - Preserves in-memory behavior when no store is injected.
- `server/security/postgresProviderHealthStore.js`
  - Adds parameterized PostgreSQL load/upsert operations.
  - Validates provider identifiers, health status, timestamps, latency and reason length.
  - Stores only provider ID, status, checked time, latency and a bounded reason; no credentials or probe payloads.
- `server/security/migrations/008_titan_provider_health.sql`
  - Adds a bounded provider health table with status and numeric constraints.
  - Migration is a file only; it is not automatically applied.
- `server/server.js`
  - Injects the PostgreSQL store only when the existing `TITAN_DATABASE_URL` connection is configured.
  - Attempts to restore snapshots at process startup. Restore errors are logged generically; missing/unavailable state remains fail-closed under strict router policy.
- Tests cover snapshot restore, invalid record filtering, persistence writes, failed persistence, PostgreSQL upserts and validation.
- `.github/workflows/task28-durable-provider-health-tests.yml` runs tests and build on this isolated branch.

## Security and operational boundaries

- Owner-only manual probe route remains the only path that initiates provider metadata checks.
- No periodic scheduler, live model inference, paid API calls, credentials reads, secret changes, DB migration execution, production mutations, merge, or deployment are included.
- Health remains an availability signal, never authorization.
- Existing router health policy is still opt-in; this task does not connect the multi-provider router to the live AI 3D generation route.
- If the database is not configured, the monitor retains the previous process-local behavior.
- If the database is configured but snapshot persistence fails, a fresh probe result is not treated as healthy by the monitor.

## Verification

Pending final-head GitHub Actions run. Tests/build must pass before Task 28 is marked complete.

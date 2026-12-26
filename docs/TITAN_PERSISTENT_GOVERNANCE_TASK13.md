# TITAN BRAIN V50 — Task 13: Persistent Governance State

Date: 2026-12-26

## Draft-branch implementation
- Refactored `server/security/controlPlane.js` to use a pluggable governance-store contract.
- Added PostgreSQL adapter `server/security/postgresGovernanceStore.js` for scoped permission grants, revocations, audit events, and the singleton Emergency Stop latch.
- Added migration `server/security/migrations/002_titan_governance_state.sql`.
- Wired the adapter to the existing PostgreSQL pool created from `TITAN_DATABASE_URL`.
- Added `TITAN_REQUIRE_DURABLE_GOVERNANCE=true`: protected routes fail closed at configuration time if no persistent store is injected.
- Status and audit reads are asynchronous and read from the selected store.
- Emergency Stop sets a local in-process latch and aborts local registered work before awaiting database persistence. This preserves local stop behavior during a database outage.
- Added adapter and control-plane tests for cross-instance persistence semantics, grant matching/revocation, audit persistence and Emergency Stop persistence.

## Data model
- `titan_permission_grants`: exact action/resource/operation, issuer, issue/expiry and revocation timestamps.
- `titan_security_audit`: append-only event rows with JSONB details and time index.
- `titan_emergency_state`: one durable singleton row for the global stopped latch and reason.

## Production enablement (not performed)
1. Provision an approved PostgreSQL database and store its connection URL only in the hosting platform's secret manager as `TITAN_DATABASE_URL`.
2. Apply migrations 001 and 002 through an authorized migration process.
3. Set `TITAN_REQUIRE_DURABLE_REVOCATION=true` and `TITAN_REQUIRE_DURABLE_GOVERNANCE=true` only after the schema and DB connection have been verified in a non-production environment.
4. Verify owner authorization, permission grant/revoke, audit reads, Emergency Stop persistence across server restarts, and database outage behavior before rollout.

No migration runs automatically. No database, production secret, Render configuration or production service was changed in this task.

## Important distributed-systems limitations
- PostgreSQL persists the Emergency Stop latch and blocks new actions across server instances, but AbortController cancellation only reaches work registered in the current Node.js process. Work already running in another process/provider is not remotely cancelled by this implementation.
- There is a narrow race between permission authorization and Emergency Stop activation across multiple server instances. A future hardening step should use a DB transaction/advisory lock or durable execution leases to make action admission and stop activation atomic across instances.
- The audit table is append-only by application convention, not cryptographically tamper-evident; database administrators can still modify it. Retention/archival policy is not configured.
- `countGrants` counts all historical grants, including expired/revoked rows.
- Without the durable-required flag, the memory adapter remains the development/test fallback. It is not durable.

## Verification
The Task 13 workflow runs `npm install`, `npm test`, and `npm run build` on this draft branch. PostgreSQL tests use a deterministic fake query pool; a real PostgreSQL integration test is still required before production use.

## Safety boundary
Draft branch only. No main merge, deployment, database provisioning, migration execution, external credential changes, paid services, or production mutation.

# TITAN BRAIN V50 — Task 12: Durable Session Revocation

Date: 2026-12-26

## Implemented on this draft branch
- Added `createPostgresRevocationStore`, a PostgreSQL adapter using parameterized SQL and a pg-compatible injected Pool.
- Added schema migration `server/security/migrations/001_titan_revoked_tokens.sql`. It stores only token IDs, expiry timestamps and creation timestamps; never bearer tokens or signing keys.
- Added shared-store revocation lookup, idempotent upsert, and expired-row purge.
- Wired an injected revocation store through RS256 runtime authentication. If a configured store throws during lookup, authentication fails closed.
- Added owner-authenticated `POST /api/admin/session/revoke` to revoke the current session. The next authenticated request using that token is rejected.
- Added optional PostgreSQL Pool initialization from server environment variable `TITAN_DATABASE_URL`. No URL or secret is stored in source.
- Added `TITAN_REQUIRE_DURABLE_REVOCATION=true` fail-closed mode. When set, RS256 and an injected store are mandatory.
- Added unit tests for persistence across adapter instances, expiry cleanup, database errors, runtime wiring and current-session revocation.

## Production enablement (not performed)
1. Provision an approved PostgreSQL database and store its connection URL only in the hosting platform's secret manager as `TITAN_DATABASE_URL`.
2. Apply the SQL migration once using an authorized database migration process.
3. Configure `TITAN_AUTH_MODE=RS256` and `TITAN_REQUIRE_DURABLE_REVOCATION=true`.
4. Verify DB connectivity and revocation behavior in a non-production environment before any production rollout.
5. Schedule periodic cleanup using the adapter's `purge()` method or an approved database job.

The application does not auto-run migrations. If the database URL is present but the schema/database is unavailable, token authentication fails closed because the revocation lookup errors. If durable revocation is required but no store is injected, runtime auth configuration fails closed.

## API behavior
- `POST /api/admin/session/revoke` requires a valid owner RS256 bearer token.
- Success revokes only the token used for that request. Its subsequent use is rejected.
- If durable revocation is not configured, the endpoint returns HTTP 503.
- If the database write fails, it returns HTTP 503 and does not claim the session was revoked.

## Explicit limitations
- No database was provisioned or connected in this task.
- No real database URL, private key, public key, Render environment variable or other secret was read or changed.
- No production migration was run.
- Permissions, audit log and Emergency Stop state in `controlPlane.js` remain in-memory; this task persists token revocations only.
- No automatic session listing, revoke-other-session workflow, OIDC provider, key rotation, main merge or deployment.
- The pool is optional. Without `TITAN_REQUIRE_DURABLE_REVOCATION=true`, the existing no-store compatibility mode remains available; this must not be described as durable revocation.

## Verification plan
- Isolated GitHub Actions workflow: `.github/workflows/task12-durable-session-tests.yml`.
- Runs `npm install --no-audit --no-fund`, `npm test`, and `npm run build` on this branch only.
- PostgreSQL adapter tests use a deterministic fake pg-compatible pool. They validate adapter behavior and cross-instance persistence semantics, but do not replace a real PostgreSQL integration test.

## Safety boundary
Draft branch only. No main merge, deployment, database provisioning, external credential change, paid service, production mutation or Hugging Face inference.

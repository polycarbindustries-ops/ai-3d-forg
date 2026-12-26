# TITAN BRAIN V50 — Task 19: Owner Approval & Provider Control Center

Date: 2026-12-26
Status: CI verified.

## Changes
- Owner-only API routes:
  - PUT /api/admin/providers/:providerId/budget
  - GET /api/admin/providers/:providerId/usage
- Routes use existing trusted owner JWT authentication; guest/non-owner access denied.
- Budget updates are recorded in the persistent governance audit adapter when configured.
- Added Provider Control Center UI: provider ID, enabled/disabled state, daily request/token/micro-USD caps, configurable input/output token rates, usage view.
- Enabling a provider requires a browser confirmation and an authenticated owner session.
- Disabling a provider is available through the same owner-only policy endpoint.
- No provider API key is entered or displayed in the UI.
- The existing usage meter is injected only when TITAN_DATABASE_URL is configured; otherwise endpoints fail closed with 503.
- Budget defaults remain disabled. No budget is provisioned or enabled by this code change.

## Safety and limitations
- This adds owner controls, not automatic provider discovery or API key provisioning.
- PostgreSQL migration 005 must be applied before the database endpoints can work.
- Current existing app routes do not invoke the multi-provider router; no paid inference is started by this task.
- Price rates must be supplied by the Owner from a current provider pricing source. Zero rates are permitted for accounting-only tests; do not interpret them as free usage.
- Task 18's reservation estimate uses prompt characters/3 and requested output cap. Provider actual usage is recorded after inference, but actual-cost overage reconciliation and daily cap suspension require a further hardening task.
- No production DB, Render env, secrets, paid provider calls, main merge or deployment.

## Verification
- Successful GitHub Actions run: `51930374231`.
- `npm install --no-audit --no-fund`: passed.
- `npm test`: 97/97 passed, 0 failed.
- `npm run build`: passed (Vite 7.3.8; 1.13 seconds).
- No real provider calls or production deployment.

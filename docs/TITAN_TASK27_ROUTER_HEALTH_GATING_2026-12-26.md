# TITAN BRAIN V50 — Task 27: Router Health Gating

Date: 2026-12-26
Branch: `titan-v50/task-27-router-health-gating`
Base: `titan-v50/task-26-verification-audit`

## Goal

Make the multi-provider router optionally consume the provider health monitor as an additional provider-selection gate, without granting authorization or weakening existing controls.

## Changes

- `server/agent/multiProviderRouter.js`
  - Adds injected `providerHealthMonitor` and explicit `providerHealthPolicy`.
  - `disabled` is the backward-compatible default; legacy routing remains unchanged when health gating is not configured.
  - `require-healthy` requires a monitor at construction and accepts only providers whose current monitor status is exactly `healthy`.
  - `unknown`, `stale`, `degraded`, `unavailable`, missing records and monitor read failures are excluded under strict policy.
  - Provider health is read before candidate selection. Health data does not grant permission.
  - Provider listing exposes only a status label, never credentials or probe payloads.
- `tests/unit/multiProviderRouter.test.js`
  - Adds tests for healthy selection, fail-closed statuses, monitor errors, backward compatibility, budget denial and fallback allowlist enforcement.
- `.github/workflows/task27-router-health-gating-tests.yml`
  - Runs the full unit/integration test suite and production build on this isolated branch.

## Security invariants

- Existing usage budget reservation remains mandatory before inference.
- Existing explicit fallback allowlist remains mandatory.
- Existing in-memory and persistent circuit-breaker checks remain in place.
- Owner permission and Emergency Stop are not bypassed or replaced by health.
- No real provider request, paid inference, secret read, database migration or production mutation is part of tests.
- Health is an availability signal only; metadata probe success does not prove model generation readiness.

## Integration boundary / remaining work

This task adds and tests the router's health-monitor injection point. The repository's current backend request flow does not yet instantiate this multi-provider router as its production generation path, and this task does not silently reroute existing AI 3D/Hugging Face generation through OpenAI/Gemini. A later integration task must explicitly wire a configured router into an approved agent execution route, preserving Owner authorization, permission scopes, Emergency Stop, usage metering and fallback policy.

Health state remains process-local and checks remain Owner-triggered/manual. Durable/shared health state and any periodic refresh policy are separate follow-up work.

## Verification

CI run 51935567196 tested commit 86ae1542439963da8c3695f7b24507b2dc1c76cc and failed 1 of 132 tests. The failure was a backward-compatibility assertion: the legacy no-capability error message had changed. The router was corrected in commit 94d3f03aee77919d4139edd54030c4c9aab10dbb to preserve the old message when health gating is disabled. The corrected final head has not yet produced a new GitHub Actions run through the available integration, so Task 27 remains **Code Updated / Tests Not Yet Verified**. Do not mark it complete until a CI run on the corrected head passes all tests and the build.

## Completion decision

Task 27 code scope is complete only if final-head CI passes. This does not mean Provider Health is fully operational or production generation is router-integrated.

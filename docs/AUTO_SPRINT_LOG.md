# TITAN 3D Autonomous Sprint Log

The live ledger is updated on automation/auto-3d-sprint-log to avoid triggering Render auto-deploy for every 20-minute log append.

- Cadence: every 20 minutes, cron */20 * * * * (UTC).
- Primary target: 12 hours / maximum 36 cycles.
- Extension: one automatic +4-hour / +12-cycle window only if Phase 1 is incomplete, a relevant code change occurred in the previous 60 minutes, and no fatal blocker/quota lock exists.
- Stop: Phase 1 complete, hard health/security/zero-spend/quota blocker, or the 12-hour/16-hour window limit.
- Monitor uses read-only health/preflight requests, local source checks, GLB validation, unit tests and production build. No AI/GPU generation requests.
- A provider that is locked because free quota cannot be independently verified is marked PARTIAL and the local-only sprint continues. Only an explicit quota-exhaustion/limit signal stops the sprint.
- Owner secrets are never read or transmitted. Protected endpoints are only probed without credentials.
- GitHub Actions monthly remaining minutes are not exposed to the standard workflow token; monitor Actions usage separately.

## Phase 1 completion criteria

1. Image-to-3D authenticated generation and validated GLB output.
2. Video-to-3D multi-view reconstruction (not a single extracted frame).
3. Text-to-3D LLM blueprint-driven generation (not only procedural templates).
4. Nine actual downloadable GLBs: lion, snake, monkey, turtle, fox, rat, jungle_tree, wooden_dice, pedestal; glTF 2.0, centered X/Z, base Y=0, height 1.0–1.5 units.

## Cycle history

| Cycle | UTC timestamp | Duration | Sprint state | Passed | Partial | Failed | Errors |
|---:|---|---:|---|---:|---:|---:|---|
| 0 | Awaiting first workflow run | — | NOT STARTED | — | — | — | — |


## Verified engineering work — 2026-12-28

- PR #212 (PBR export hardening) merged to `main`; merge commit: `4862ddaa0707bd9e190797aff9b3ef7cd5e2e062`.
- PR #212 head: `bb7ee3535b6fbbd0c6ca16642fd9e641e35a28d4`; Full Regression Tasks 174–194 run #1213: SUCCESS; TITAN V50 Verification run #599: SUCCESS. All 11 PR check-runs completed successfully.
- Milestone C branch: `feat/offline-queue-resume-hardening`.
- Added `www/js/offline3DResume.js`: coalesced online, visible-tab and Capacitor app-resume triggers; bounded exponential retry with optional jitter; disposable listeners.
- Added localStorage serialization fallback for queued image Blob records when IndexedDB is unavailable; queue listing, retry metadata updates and removal now include fallback records. Browser storage quota may still reject large base64 payloads; errors remain visible rather than silently dropping the job.
- Wired app queue resume through the coordinator. Existing local Image-to-3D relief generation continues through the local GLTFExporter path; it remains a 2.5D standee fallback, not neural full 3D.
- Added tests: `tests/unit/offline3DResume.test.js` and `tests/unit/offline3DQueuePersistence.test.js`. Test totals are intentionally pending CI; no test pass count is claimed here.
- Changes on this branch: `63048d6`, `37ffd88`, `9d2b5c2`, `65f6464`, `f1c38ce` (module, tests, app wiring, IndexedDB/localStorage fallback, persistence tests).
- No Jungle Ludo repository changes. No paid provider calls, billing, owner-code edits, zero-spend flag edits, Light Theme edits, or PR #198/#199 changes.

- Milestone B local validation slice also added on this PR branch: `www/js/procedural/blueprintValidation.js` validates bounded text blueprints and image decode budgets before local geometry/export. Text-to-3D remains a deterministic local shape registry; no LLM or external free-tier provider is called because free API credentials/quota are not verified.
- Added `tests/unit/blueprintValidation.test.js` for malformed JSON, unsupported fields, shape/style/schema constraints, MIME/size/dimension limits and no-provider-call metadata. CI for the final PR head is pending.
- Additional commits: `975928d`, `6c8425d`, `e13b5e1`, `1936870`, `bdc4f14`, `335ce37`, `2325536`.

## In-app 12-hour Sprint Bot — implementation record

- Branch: `feat/titan-in-app-12h-sprint-bot`.
- PR #212 checkpoint reverified: merged at `4862ddaa0707bd9e190797aff9b3ef7cd5e2e062`; PR head check-runs: 11 successful, 0 failed; recorded named regression #1213 and V50 verification #599 both SUCCESS.
- Added `server/sprintBot.js`: 720-minute wall-clock cap, serialized atomic state-file writes, persisted queue, interrupted-task recovery, bounded retry backoff, fixed task-type allowlist, and automatic queue cycling. State reports `startedAt`, `elapsedMinutes`, `completedTasks`, `activeTask`, and `nextTask`.
- Added protected `GET/POST /api/sprint/bot` routes. All reads authenticate and all mutations use the existing rate-limited owner gate. Boot auto-start requires `TITAN_ZERO_SPEND_CONFIRMED=true`, a configured 16+ character `TITAN_ACCESS_CODE`, and Emergency Stop disabled.
- The worker executes only fixed local commands: unit tests, production build, security-policy tests, offline queue tests, blueprint validation tests, and local GLB generation. It makes no Groq/Gemini/Cloudflare/Hugging Face calls; provider microtasks remain disabled pending independent free-tier verification.
- Added `docs/sprint-queue.json`; state is written to `SPRINT_STATE_PATH`, otherwise `RENDER_DISK_MOUNT_PATH` when configured, otherwise the app's local `data/` directory. The default filesystem may be ephemeral across Render instance replacement; a persistent mount must be configured to guarantee state survival across replacement/redeploy.
- Added AI Chat 12h Sprint Bot panel with progress, current/next task, completed log, Start/Resume/Pause/Next Task controls, offline intent sync, online/visibility resume, and native Capacitor `appStateChange` via `@capacitor/app`.
- Existing `.github/workflows/titan-3d-auto-runner.yml` retains `*/20 * * * *` and posts sanitized cloud-runner handoff metadata to the relay when `TITAN_RELAY_SECRET` is configured.
- Added tests in `tests/unit/sprintBot.test.js`; extended route-policy tests; added cloud-handoff assertions to `tests/unit/sprintRelay.test.js`. CI test totals are pending and are not pre-claimed.
- No Jungle Ludo repository writes. No provider calls, paid services, access-code values, Light Theme changes, or PR #198/#199 edits.

## In-app 12-hour Sprint Bot — implementation record

- Branch: `feat/titan-in-app-12h-sprint-bot`.
- PR #212 checkpoint reverified: merged at `4862ddaa0707bd9e190797aff9b3ef7cd5e2e062`; PR head check-runs: 11 successful, 0 failed; named Full Regression #1213 and TITAN V50 Verification #599 both SUCCESS.
- Added `server/sprintBot.js`: 720-minute wall-clock cap, serialized atomic state-file writes, persisted task queue, interrupted-task recovery, bounded exponential retry, fixed task-type allowlist, and queue cycling. State reports `startedAt`, `elapsedMinutes`, `completedTasks`, `activeTask`, and `nextTask`.
- Added owner-protected `GET/POST /api/sprint/bot`. Reads authenticate; mutations use the existing rate-limited owner gate. Boot auto-start requires `TITAN_ZERO_SPEND_CONFIRMED=true`, a configured 16+ character `TITAN_ACCESS_CODE`, and Emergency Stop disabled.
- Fixed local worker allowlist: complete unit tests, production build, security-policy tests, offline queue tests, blueprint validation tests, and local GLB generation. No Groq/Gemini/Cloudflare/Hugging Face calls are made; provider microtasks remain disabled pending independently verified free-tier eligibility.
- Added `docs/sprint-queue.json`. State path uses `SPRINT_STATE_PATH`, then `RENDER_DISK_MOUNT_PATH` if configured, otherwise local `data/`. The default filesystem may be ephemeral across Render instance replacement; configure a persistent mount to guarantee state survives replacement/redeploy.
- Added the AI Chat 12h Sprint Bot card with progress, active/next task, completed log, Start/Resume/Pause/Next Task controls, offline intent sync, online/visibility resume, and native Capacitor `appStateChange` through `@capacitor/app`.
- Existing `.github/workflows/titan-3d-auto-runner.yml` retains the `*/20 * * * *` schedule and posts sanitized cloud runner handoff metadata to the relay when `TITAN_RELAY_SECRET` is configured.
- Added `tests/unit/sprintBot.test.js`; extended `tests/unit/httpPolicy.test.js`; extended `tests/unit/sprintRelay.test.js`. CI test totals are pending and are not pre-claimed.
- No Jungle Ludo repository writes. No provider calls, paid services, access-code values, Light Theme changes, or PR #198/#199 edits.

## Offline sprint action durability — next milestone

- PR #214 is merged to `main` at `4ca5708ac72edf5aa3b2a2dde282befb1bfd7fad`.
- Added `enqueueSprintIntent`, `listQueuedSprintIntents`, `updateQueuedSprintIntent`, and `removeQueuedSprintIntent` to `www/js/localFirstStore.js`. The queue stores allowlisted `start`, `resume`, `pause`, and `next-step` intents in the existing IndexedDB object store and falls back to bounded localStorage storage when IndexedDB is unavailable.
- AI Chat now queues offline sprint controls, drains them in creation order after online/visibility/Capacitor resume, preserves owner-auth failures for later, and retries transient failures with bounded exponential backoff.
- Added persistence, ordering, allowlist, retry metadata and removal tests in `tests/unit/offline3DQueuePersistence.test.js`.
- No paid provider calls, secrets, security gates, Light Theme, PR #198/#199 or Jungle Ludo changes. CI counts pending.


## GitHub-backed Sprint Bot checkpoint recovery — implementation candidate

- Branch: `feat/titan-sprint-github-checkpoint`.
- Added a schema-versioned, public read-only export from the in-app Sprint Bot at `GET /api/sprint/relay/checkpoint`. Export fields are allowlisted and strip task result text and error messages; no owner credentials, relay secrets or user files are exposed.
- Added `scripts/sync-sprint-checkpoint.mjs`: the scheduled GitHub Actions runner requests the protected Render snapshot and writes only `titan-sprint-bot-state.json` to the dedicated `titan-sprint-state` branch using the workflow's built-in `GITHUB_TOKEN` and `contents: write` permission. It skips safely if the token or Render endpoint is unavailable.
- The Render process checks the latest public raw checkpoint at boot and restores it only when its validated `updatedAt` is newer than local state. Remote task types are allowlisted; status values, timestamps, completion history and active/pending tasks are bounded and sanitized before use.
- This is a **best-effort 20-minute cloud checkpoint**, not synchronous database durability: changes made after the last successful scheduled sync can be lost on an immediate Render replacement. The checkpoint JSON file contains operational sprint metadata only; the dedicated branch is based on the public main branch and therefore also inherits the repository source tree. Never place owner codes, tokens, uploaded user files or secrets in the checkpoint.
- No new secrets, paid services, provider calls, Jungle Ludo repository writes, or owner access-code changes. The checkpoint endpoint is public because the dedicated checkpoint branch is public; its payload is limited to operational task state. PR CI and live Render boot restoration must pass before calling this milestone verified.


## Secure recovery and cumulative sprint accounting — Phase 1 update

- Recovery endpoint is owner-authenticated using the same fail-closed gate as other Sprint Bot controls. Missing or invalid owner credentials are rejected; the recovery workflow sends the owner secret from GitHub Actions repository secrets and never prints the secret.
- Sprint Bot now reports cumulative active minutes, a dynamic `X / 720 min` or `X / 960 min` label, cycle count, completed task count and an explicit status badge. Paused time is excluded from active-minute accounting.
- One guarded +4h extension may activate only at the 12h cap when tasks remain pending, zero-spend is confirmed, Emergency Stop is clear and the owner access code is configured. The extended cap is 16h total; no provider/GPU work is enabled.
- Video-to-3D remains a single-best-frame bridge, not multi-view reconstruction. Local fallback remains a PBR-hardened 2.5D relief, not full 3D reconstruction.
- Tier 2 provider calls remain disabled unless free quota and credentials are independently verified. Tier 3 neural generation is not claimed as validated in this Phase 1 change.


## Sprint recovery and continuous local validation — 2026-12-29

- Root cause of the earlier no-progress stop: the preceding run was a `push` event, not the requested `workflow_dispatch`; dispatch-only recovery/start inputs were therefore false. The cloud runner correctly treated `STOPPED_NO_ACTIVE_PROGRESS` as terminal and skipped a cycle. A manual dispatch with `restart=true` resets the GitHub cloud-runner ledger and requests a fresh 720-minute in-app clock through the authenticated start route. The in-app restart preserves completed-task history and pending work; it does not bypass owner-auth, zero-spend or Emergency Stop gates.
- Recovery and start now log exact Render HTTP status and response body (never request headers/secrets), verify all six allowlisted blocked IDs were requeued, then verify the authenticated start POST and a follow-up GET report API `status=running` (the UI maps this to `ACTIVE`).
- Recovery endpoint is included in the same POST owner-auth allowlist as `/api/sprint/bot`. Retry counters reset to zero in the existing server recovery handler.
- The in-app queue now chains explicit GLB binary/normalization regression and PBR material safety tests, plus offline queue, blueprint validation and production build checks. Existing fixed task types remain local-only; no provider/GPU tasks were added.
- Gallery availability checks have an explicit empty/missing/error message and retry action. Provider status control is labelled `Refresh status`; provider checks remain read-only.
- CI results are recorded only after the PR's actual checks complete.

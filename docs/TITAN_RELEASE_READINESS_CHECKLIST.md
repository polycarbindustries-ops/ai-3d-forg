# TITAN BRAIN V50 — Release Readiness Checklist

Status: engineering checklist; release is **not certified** until every applicable gate is evidenced.

## 1. Build and source integrity
- [ ] Required GitHub Actions checks pass on the exact release commit.
- [ ] Production Vite build passes.
- [ ] Android web bundle validation passes.
- [ ] Debug APK artifact is downloaded, SHA-256 recorded, and tied to the same commit.
- [ ] APK is installed and launched on a physical Android device.
- [ ] Release notes, version, commit, and artifact hashes are recorded.

## 2. Runtime and owner access
- [ ] Render deploy for the release commit is LIVE.
- [ ] `/health`, `/api/health`, `/api/providers`, and `/api/config` return expected responses.
- [ ] Owner access-code configuration probe returns HTTP 401 for an unauthenticated request when the server code is configured.
- [ ] Missing owner-code configuration remains fail-closed (503); never bypass the gate.
- [ ] Authenticated owner request succeeds without placing the secret in logs, URLs, screenshots, or source.
- [ ] Protected Agent and Chat routes reject requests without valid authorization.
- [ ] CORS preflight and allowed-origin policy are verified.

## 3. 3D viewer and assets
- [ ] Viewer initializes on supported Android hardware and falls back cleanly when WebGL is unavailable.
- [ ] Load, replace, cancel/supersede, and dispose model cycles without stale callbacks.
- [ ] GLB/GLTF upload, progress, rendering, and download are verified with real test files.
- [ ] Shared geometry/material/texture disposal does not double-dispose resources.
- [ ] Background/foreground transitions pause and resume rendering.
- [ ] One-finger rotate, two-finger dolly/pan, pinch, and drag are verified on touch hardware.
- [ ] Physical Android acceptance runbook sections A–F are completed with device, OS, APK hash, and evidence recorded.
- [ ] Repeated model replacement does not show growing GPU memory or context loss.

## 4. Chat, offline behavior, and privacy
- [ ] Offline mode produces an explicitly labelled local demo response, never represented as a live model answer.
- [ ] Live provider calls remain disabled unless a genuinely free quota is independently verified.
- [ ] Chat replies remain attached to the conversation that originated the request.
- [ ] History persistence survives reload when the user enables local history.
- [ ] Turning history saving off clears the stored workspace snapshot and prevents restoring it.
- [ ] Export/import round-trip succeeds; malformed and oversized imports are rejected.
- [ ] Browser storage quota/unavailable errors are handled without losing the visible session.
- [ ] IndexedDB offline queue survives reload and retries only through the authenticated API client.
- [ ] Local GLB preview cache obeys the 24 MiB total / 12 MiB per-file cap and evicts least-recently-used assets.
- [ ] Service worker caches only same-origin shell/static GET assets; API routes are never cached.
- [ ] Offline → online queue replay, duplicate handling, and pending status are tested on a physical Android device.
- [ ] Queue item is persisted before the first network send when local history is enabled; the same `X-Titan-Queue-Id` is used for the initial POST and all retries.
- [ ] Queue replay uses a stable per-item idempotency key; server rejects same-key/different-payload reuse with HTTP 409.
- [ ] Concurrent retries are deduplicated within one backend process; transient 5xx responses are not cached.
- [ ] Cross-tab retry uses the Web Locks API where supported; fallback remains protected by server idempotency.
- [ ] Retry backoff is persisted per queued item and capped at five minutes.
- [ ] Server idempotency limitations across deploys/restarts and multiple instances are accepted; this is not a billing-grade exactly-once guarantee.
- [ ] No private chat content is sent to telemetry or provider diagnostics.

## 5. Security and zero-spend
- [ ] Secrets exist only in environment/secret stores; none are committed or printed.
- [ ] Provider credentials are not treated as proof of authentication or free quota.
- [ ] No paid provider calls, billing, auto-top-up, paid fallback, or paid API usage.
- [ ] Auth gates, input validation, request-size limits, and rate limits are tested.
- [ ] No secrets or user content appear in health-monitor logs.
- [ ] Third-party dependencies and lockfile are reviewed for release.

## 6. Performance and Android UX
- [ ] Main workspace loads without a white screen or unbounded spinner.
- [ ] Primary touch targets meet the 44 px minimum design target.
- [ ] Keyboard, viewport resize, safe-area, and orientation changes are checked.
- [ ] Viewer render loop pauses while the document is hidden.
- [ ] Repeated navigation and upload cycles do not leak object URLs or listeners.
- [ ] Low-memory and WebGL-unavailable devices retain access to chat/workspaces.
- [ ] Low-memory viewer profile caps pixel ratio at 1.25, disables antialiasing, and reduces shadow-map resolution.
- [ ] WebGL context-loss recovery displays a reload instruction without crashing other workspaces.

## 7. Final sign-off
- [ ] Automated CI evidence linked to the exact commit.
- [ ] Render live deploy ID and runtime probe results recorded.
- [ ] Physical-device test evidence recorded.
- [ ] Known limitations are disclosed (including local procedural geometry vs. AI generation).
- [ ] Release owner explicitly approves publication/distribution.

## Current known limitations
- Debug APK CI packaging is not a physical-device test or Play Store release.
- Procedural Text-to-3D fallback is deterministic local geometry, not AI generation.
- Image-to-3D live generation remains disabled while free quota is unverified.
- Video-to-3D is not implemented/verified as a working generation path.
- Browser-level end-to-end visual inspection must be performed on an accessible browser/device.

## 7. Physical Android acceptance evidence
- Runbook: [TITAN_ANDROID_DEVICE_ACCEPTANCE.md](./TITAN_ANDROID_DEVICE_ACCEPTANCE.md)
- [ ] Install, launch, workspace navigation, and background/foreground pass.
- [ ] Chat history toggle, export/import, and offline persistence pass.
- [ ] Offline queue survives relaunch; online retry produces at most one assistant result.
- [ ] Touch gestures, viewport resize, model replacement, and viewer recovery pass.
- [ ] Low-memory profile and bounded cache behavior pass.
- [ ] Owner gate, zero-spend, and secret-handling checks pass.
- [ ] Device acceptance evidence is reviewed before any release certification.


## 8. v1.0 release notes and handoff (2026-12-28)

### Candidate identity
- Application version: `1.0.0` (Debug candidate; not a Play Store production release).
- Main source commit: `5c57981bb11b8a34c3dd2c554e69f5d23181cccd`.
- PR #180: merged; required CI checks passed.
- Render deployment for the handoff commit: `dep-dcolprom7kps739kq3tg` — LIVE.

### Included v1.0 candidate capabilities
- Three.js-based 3D workspace and mobile-oriented viewer safeguards.
- Device-local IndexedDB/localStorage/cache adapters with bounded local preview caching.
- Offline chat queue with stable idempotency IDs persisted before first send, retry reuse, bounded server-side in-process deduplication, and same-key/different-payload HTTP 409 protection.
- Advisory agent and storage readiness routing only; no claim of live ChatGPT/Claude/Gemini collaboration.
- Zero-spend provider posture: provider generation remains disabled unless an eligible free quota is independently verified. No paid fallback, billing, credits, or auto-top-up.

### Verified artifact for exact handoff commit
- Android workflow: `52154654662` — SUCCESS.
- Artifact ID: `17993319701`.
- Artifact ZIP SHA-256: `e775f1e2c1338a1b69223ed22c324750ed0f7223ade64375d7b9156e39b17f00`.
- Extracted `app-debug.apk`: 4,989,806 bytes.
- APK SHA-256: `2333b6cfb685fcea8867fe59d235605625ae1b87922d0b1cd8589099f65b79a3`.
- Artifact is a Debug APK and requires physical-device acceptance before release certification.

### Handoff gates — still open
- [x] Main commit regression workflow: `52154654722` — SUCCESS.
- [x] Main commit automated verification workflow: `52154654795` — SUCCESS.
- [x] Main commit Android Debug APK workflow: `52154654662` — SUCCESS; artifact downloaded and hash verified.
- [x] Render deploy for handoff commit is LIVE.
- [ ] Fresh owner-gate probe after the handoff deploy returns HTTP 401 `UNAUTHORIZED`. Last available probe was earlier and returned HTTP 503 `ACCESS_CODE_NOT_CONFIGURED`; do not infer current status from that stale probe.
- [ ] Physical Android acceptance runbook A–F completed and evidence recorded.
- [ ] Release owner approval for distribution.

### Known limitations / non-goals
- No global exactly-once guarantee: server idempotency is bounded and in-memory per process.
- Remote storage integrations remain disabled until authorized connections and a verifiable zero-cost free tier are available.
- Agent mesh is advisory metadata, not actual multi-provider execution.
- Text-to-3D fallback is local procedural geometry; image-to-3D and video-to-3D live generation are not certified.
- This candidate is not production/Play Store certified.

### Automated continuation contract
- Workflow: `.github/workflows/titan-auto-continue.yml`.
- Queue manifest: `config/titan-task-queue.json`.
- Runner: `scripts/titan-auto-continue.js`.
- It wakes on scheduled intervals and relevant workflow completion events, advances at most one dependent build task at a time, and records external gates as pending without waiting.
- Bounded retries use the GitHub run-attempt counter and 5/15-minute backoff. Concurrency is serialized; no unbounded loops or duplicate parallel dispatches.
- The workflow uses the ephemeral `GITHUB_TOKEN` for GitHub Actions API calls only. No provider API key is read, and no provider generation API is called.
- Manual gates (physical device test, owner-gate confirmation, distribution approval) are never auto-marked complete.

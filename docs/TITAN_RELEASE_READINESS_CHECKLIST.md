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
- [ ] Queue item is persisted before the first network send when local history is enabled; the same `X-Titan-Queue-Id` is used for the initial POST and all retries.\n- [ ] Queue replay uses a stable per-item idempotency key; server rejects same-key/different-payload reuse with HTTP 409.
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

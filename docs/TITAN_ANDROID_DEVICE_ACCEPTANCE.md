# TITAN BRAIN V50 — Physical Android Acceptance Runbook

Release candidate: record the exact Git commit and APK SHA-256 before testing.
Do not enter API keys or the owner access code into screenshots, bug reports, URLs, or chat.

## Test record
- Test date/time:
- APK commit:
- APK SHA-256:
- Device model:
- Android version:
- WebView / Chrome version:
- Tester:
- Result: NOT RUN / PASS / FAIL
- Evidence filenames (redact private content):

## A. Install and launch
1. Install the Debug APK from the verified workflow artifact.
2. Launch TITAN BRAIN V50 and wait for the home/chat workspace.
3. Navigate Dashboard → AI Chat → 3D Studio → AI Agents → Files → AI Chat.
4. Confirm no blank screen, stuck loading overlay, or navigation lock.
5. Background the app for 30 seconds, return, and confirm the current workspace remains usable.

Pass: all workspaces open; no crash or persistent spinner.

## B. Chat persistence and export
1. With “Save history on this device” enabled, create a test conversation containing non-sensitive sample text.
2. Close and relaunch the app; verify the conversation is restored.
3. Export the workspace and confirm a non-empty export file is produced.
4. Import that export into a test workspace and verify the sample conversation appears.
5. Disable history saving; verify the saved workspace snapshot is cleared and does not restore after relaunch.

Pass: history obeys the toggle; export/import round-trip works; private content is not sent to telemetry.

## C. Offline queue and idempotency
1. Enable history saving and create one harmless test prompt.\n2. Confirm the client persists a queue item and stable idempotency key before the first network send.\n3. Inspect the request in a local test proxy/devtools (do not capture secrets): the first POST and every retry must carry the same `X-Titan-Queue-Id`.
4. Turn on Airplane mode before sending; verify a clear pending-sync message and no claim of a live AI answer.
5. Close and relaunch while offline; verify the queued item remains.
6. Restore connectivity; wait for the configured retry window.
7. Confirm one assistant result at most is attached to the original conversation.
8. Repeat while opening the app in two tabs/windows where supported; verify Web Locks prevents parallel replay where available and server idempotency prevents duplicate execution.
9. Repeat with backend unavailable; verify exponential retry and no rapid request loop.

Pass: the queue item is written before first send; one queue ID is reused for the initial POST and all retries; same-key/same-payload retries replay successful responses; different payload under the same key returns HTTP 409; transient 5xx responses are not cached. A lost-response test must simulate server success followed by client connection loss, then confirm retry returns the cached response without a second provider execution.

Note: server idempotency is in-memory and bounded to one running process (10-minute successful-response window, up to 500 keys). It does not guarantee cross-deploy deduplication because Render may restart or run multiple instances. Do not use this as a billing-grade exactly-once guarantee.

## D. 3D viewer and touch controls
1. Open 3D Studio and load a small known-good GLB test model.
2. Rotate with one finger; pinch with two fingers; pan/dolly using the supported two-finger gesture.
3. Resize/rotate the device and verify the viewer remains inside its panel.
4. Replace the model repeatedly (at least 10 cycles) and check that old models are no longer displayed.
5. Background and foreground the app; verify the viewer recovers or displays a clear fallback.
6. If the device reports WebGL context loss, verify the app displays recovery guidance and chat remains usable.

Pass: gestures are responsive; no clipped viewer; no crash; no progressive severe slowdown.

## E. Low-memory and storage behavior
1. Use a device with 4 GB RAM or less if available; otherwise record the device memory class.
2. Load and replace multiple small GLB files.
3. Confirm the viewer uses the low-memory profile on a mobile viewport (pixel ratio cap 1.25, antialiasing off, low-power renderer, 512 shadow map).
4. Confirm cached GLB previews stay within 24 MiB total and 12 MiB per file.
5. Confirm oldest least-recently-used cached assets are removed first when space is needed.
6. If browser storage is cleared by Android, confirm the app still launches and explains that local data may need to be restored from export.

Pass: no crash or unbounded storage growth. Record any OS storage eviction.

## F. Network and security
1. Confirm the app still works in local/offline demo mode when Render is unavailable.
2. Verify provider calls remain disabled under the zero-spend policy.
3. Verify unauthenticated owner-only routes fail closed.
4. Never share the owner code or provider keys in test evidence.
5. Verify Render owner-code monitor is HTTP 401 when configured, and HTTP 503 only when deliberately missing; never bypass authentication.

## Final decision
- [ ] All sections A–F pass on at least one physical Android device.
- [ ] No unresolved P0/P1 crashes, data loss, duplicate sends, or auth bypasses.
- [ ] APK hash matches the release record.
- [ ] Render deploy commit matches the APK release commit.
- [ ] Owner-code probe returns expected 401.
- [ ] CI, regression, Android bundle, and production build all pass.
- [ ] Zero-spend and secret-handling review passes.

A Debug APK is not a Play Store production release. Do not mark release-ready until the above evidence is attached and reviewed.

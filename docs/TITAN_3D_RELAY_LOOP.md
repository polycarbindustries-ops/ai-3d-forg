# TITAN 3D Three-Node Relay

## Nodes
- **A — GitHub Actions:** the existing `titan-3d-auto-runner.yml` cron/manual runner performs bounded health retries, optional Render deploy-hook recovery, regression/build checks, log updates, and a secured Render heartbeat.
- **B — Render:** `GET /api/sprint/relay` exposes sanitized watchdog state. `POST /api/sprint/relay` accepts heartbeats only when `TITAN_RELAY_SECRET` is configured and the `x-titan-relay-secret` header matches. An in-memory watchdog can dispatch Node A after a 45-minute missed heartbeat when `GITHUB_DISPATCH_TOKEN` is configured.
- **C — In-app local worker:** Image-to-3D requests are persisted in the existing IndexedDB store. The app retries local GLB relief generation on startup, online reconnect, tab visibility return, and Capacitor app resume. This is a local 2.5D relief fallback, not neural reconstruction.

## Optional secrets / environment
Configure these only when the owner is ready to provision them. No secret values are committed:
- GitHub Actions secret `TITAN_RELAY_SECRET`: same high-entropy value as Render environment `TITAN_RELAY_SECRET`; enables Node A authenticated heartbeats.
- Render environment `GITHUB_DISPATCH_TOKEN`: fine-grained token limited to Actions:write on `polycarbindustries-ops/ai-3d-forg`; enables Node B workflow handoff.
- GitHub Actions secret `RENDER_DEPLOY_HOOK_URL`: optional HTTPS Render deploy hook; used only after health retries fail.
- GitHub Actions secret `JUNGLE_LUDO_DISPATCH_TOKEN`: token with repository-dispatch permission on `polycarbindustries-ops/jungle-ludo`; enables cross-repository GLB handoff.

If a secret is absent, its relay edge is explicitly reported as PARTIAL/disabled. The app does not prompt repeatedly and no owner access code is reused for relay authentication.

## Safety and bounded operation
- The GitHub schedule is every 20 minutes; the sprint itself remains bounded to its 12-hour target and one controlled +4-hour extension.
- Render watchdog state is process-memory only. It resets on Render restart and is not a durable queue.
- The Android local worker runs when the app starts, returns to foreground, or reconnects. Browser background execution is not guaranteed after the app is closed or the OS suspends it; cloud Node A is the continuity mechanism.
- The service worker does not execute Three.js/GLTFExporter jobs. Local GLB generation requires an active page/WebView.
- All provider/GPU requests remain subject to existing zero-spend and owner-access gates. No automatic paid failover is permitted.

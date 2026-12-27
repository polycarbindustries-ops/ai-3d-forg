# TITAN BRAIN V50 — Release Candidate Status

Status: **NOT RELEASE CERTIFIED**. PR #180 is merged; CI and the merged-commit APK build passed. Physical Android acceptance and owner-code 401 verification remain open.

## Candidate changes under review
- Pull request: https://github.com/polycarbindustries-ops/ai-3d-forg/pull/180 (merged)
- Merged main commit: f3a3ea90c12e34f579be49b5c172ffce6c42e3f5
- Includes bounded device-local storage, advisory agent/storage routing, runtime status polling, stable client/server chat idempotency, and Android acceptance documentation.
- PR checks: all passed (full regression, production build, Android web bundle, automated verification and task validations).

## Latest verified APK for merged commit
- Workflow: 52154355163 — success
- Artifact ID: 17993614528
- Commit: f3a3ea90c12e34f579be49b5c172ffce6c42e3f5
- APK size: 4,989,806 bytes
- SHA-256: 4ed6cb6db50fba399e2b6070922e62bae5dbe93b7f27fb245ac700110cfa651c
- APK archive extracted and SHA-256 verified. Physical device install/launch is still pending.

## Render owner gate — last observed baseline
- Live deployment observed: dep-dcolon61egvs73bpm1eg
- Deployed commit: f3a3ea90c12e34f579be49b5c172ffce6c42e3f5
- /health: HTTP 200
- /api/health: HTTP 200
- /api/providers: HTTP 200
- Owner configuration: HTTP 503 ACCESS_CODE_NOT_CONFIGURED (latest monitor run 52154355173)
- Unauthenticated Agent/Chat probes: HTTP 503 ACCESS_CODE_NOT_CONFIGURED
- Expected after a valid server-side owner code is configured and redeployed: unauthenticated protected POST returns HTTP 401 UNAUTHORIZED.
- Never place the owner code in source, URL, screenshots, CI logs, or chat. The monitor reads only safe HTTP status and response code.

## Chat retry safety
- With local history enabled, the queue record is persisted before the first network request.
- The initial /api/chat POST and every retry reuse the same X-Titan-Queue-Id.
- Client in-tab pending guard prevents duplicate submits in one conversation.
- Web Locks serializes cross-tab queue replay where supported.
- Server registry coalesces concurrent same-key/same-payload work, replays successful responses for 10 minutes, rejects same-key/different-payload with HTTP 409, and does not cache non-2xx results.
- Registry capacity is bounded to 500 keys and is in-memory for one backend process. Render restart or multiple instances can lose/shared-state gaps; this is not a global exactly-once guarantee.
- Do not use this in-memory deduplication as a financial, billing, or irreversible-action idempotency guarantee.

## Free-tier storage and agent mesh
- IndexedDB/localStorage/Cache API are device-local adapters.
- GitHub Actions artifacts are build delivery, not runtime cache.
- Cloudflare KV/R2, Supabase, Firebase, Hugging Face Datasets, and Google Drive remote writes remain disabled until an authorized account connection, documented free quota, and zero-cost path are independently verified.
- Agent mesh is coordinated advisory/readiness metadata only. Gemini/Claude/other provider-to-provider calls are not enabled or claimed.
- Provider calls remain disabled unless free quota is verified; paid calls and billing remain prohibited.

## Physical Android acceptance — NOT RUN
Use docs/TITAN_ANDROID_DEVICE_ACCEPTANCE.md and record:
- Device model, Android version, WebView/Chrome version, test date/time.
- Exact merged APK commit and SHA-256.
- Sections A–F results and redacted evidence filenames.
- Offline → online retry, simulated lost response, cross-tab retry, touch controls, GLB replacement, WebGL recovery, low-memory cache eviction, export/import, and owner gate behavior.

## Release gates still open
- [x] PR #180 merged with all required checks passing.
- [x] APK artifact built from the merged commit, downloaded, and SHA-256 verified.
- [x] Render deploy for merged commit is LIVE.
- [ ] Owner-code probe returns expected HTTP 401 after the secret is configured and deployment is live.
- [ ] Physical Android acceptance runbook A–F completed.
- [ ] No unresolved P0/P1 crash, data-loss, duplicate-send, or auth-bypass issue.
- [ ] Release owner explicitly approves distribution.

A Debug APK is a test artifact, not a Play Store production release.
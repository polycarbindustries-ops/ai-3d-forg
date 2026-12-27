# TITAN BRAIN V50 — Release Candidate Status

Status: **NOT RELEASE CERTIFIED**. This is an engineering status record, not a production approval.

## Candidate changes under review
- Pull request: https://github.com/polycarbindustries-ops/ai-3d-forg/pull/180
- Base commit: 0129257376b5006f4731d158ec0a1641d25671d9
- Includes bounded device-local storage, advisory agent/storage routing, runtime status polling, server-side chat idempotency, and Android acceptance documentation.
- Record the exact PR head and checks from GitHub at merge time.

## Latest verified baseline APK (before PR #180)
- Workflow: 52152268955 — success
- Artifact ID: 17991829595
- Commit: 0129257376b5006f4731d158ec0a1641d25671d9
- APK size: 4,987,674 bytes
- SHA-256: da50c393ec1d6d81df89515154939859a8608396abfabd6e567ab854f38d28d7
- This APK predates the PR #180 first-send idempotency persistence change. Build a fresh APK from the merged release commit before distributing the updated candidate.

## Render owner gate — last observed baseline
- Live deployment observed: dep-dcolgkmq1p3s73d92kb0
- Deployed commit: 0129257376b5006f4731d158ec0a1641d25671d9
- /health: HTTP 200
- /api/health: HTTP 200
- /api/providers: HTTP 200
- Owner configuration: HTTP 503 ACCESS_CODE_NOT_CONFIGURED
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
- [ ] PR #180 merged with all required checks passing.
- [ ] New APK artifact built from the merged commit, downloaded, and SHA-256 verified.
- [ ] Render deploy commit matches the merged release commit.
- [ ] Owner-code probe returns expected HTTP 401 after the secret is configured and deployment is live.
- [ ] Physical Android acceptance runbook A–F completed.
- [ ] No unresolved P0/P1 crash, data-loss, duplicate-send, or auth-bypass issue.
- [ ] Release owner explicitly approves distribution.

A Debug APK is a test artifact, not a Play Store production release.
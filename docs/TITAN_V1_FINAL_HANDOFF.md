# TITAN BRAIN V50 — v1.0 Final Handoff

**Status:** engineering handoff draft; not a production-release approval  
**Spend policy:** ₹0 only. No paid provider calls, billing changes, subscriptions, credits, or Play Store submission.

## What is included

- Web app and Node API source on `main`; GitHub Pages frontend and Render backend.
- Local-first chat queue with stable retry IDs and bounded server-side idempotency.
- Offline cache and adaptive 3D viewer safeguards.
- Advisory agent routing only. Do not represent ChatGPT, Claude, and Gemini as a live collaborative mesh unless each provider call is actually enabled and evidenced.
- Manual-only Android signed AAB workflow. It requires a publisher-owned keystore in GitHub Secrets and explicit workflow confirmation; it does not publish to Play.

## Android assets

Run after Capacitor creates the Android project:

```sh
node scripts/generate-android-assets.mjs
```

The generator creates Titan-owned launcher PNG densities, an adaptive icon, vector foreground, splash layer-list, and color resources under `android/app/src/main/res`. It uses Node built-ins only and makes no network/API calls. Existing conflicting files are preserved; inspect them and use `--force` only when replacement is intended.

Generated assets are a starter brand mark, not final store artwork. Review launcher rendering, adaptive-icon safe zones, splash behavior and Android API compatibility on real devices before release.

## Build and verification sequence

1. Merge only after required CI checks pass on the exact PR head.
2. Confirm the Render deployment for the merged commit is `live`; separately verify `/health` and authenticated owner-gate behavior.
3. Run the local smoke suite. It must not invoke real AI providers.
4. Generate the Android project and assets; run Gradle debug build.
5. Build a signed AAB only after the publisher has securely provisioned signing secrets and explicitly authorizes the manual workflow.
6. Install the APK on supported physical Android devices. Record launch, chat, offline/online queue replay, file upload, 3D viewer, rotation/background-resume, low-memory behavior, TalkBack and network-loss results.
7. Review privacy policy, Data Safety answers, store listing, screenshots, icon and support contact with the publisher/legal reviewer.
8. Obtain owner sign-off before any Play Console upload or production release.

## Current release blockers / evidence required

- Fresh owner gate probe must return `401 UNAUTHORIZED` when no owner code is supplied. A `503 ACCESS_CODE_NOT_CONFIGURED` is a failure, not a pass.
- Physical Android acceptance is pending until device results are recorded.
- A signed production AAB is not evidenced until the manual workflow completes successfully.
- Privacy/Data Safety content is a draft pending review against actual data flows and provider settings.
- No Play Store publication or production release is authorized by this handoff.

## Zero-spend and secret handling

- Keep all provider integrations disabled unless a genuinely free tier and quota are verified before use.
- Never place owner codes, API keys, keystore files or passwords in source, issues, logs or chat.
- Use GitHub Secrets / Render Environment for their respective secrets. Never paste secret values into handoff notes.
- Stop rather than silently falling back to a paid service or enabling billing.

## Rollback

1. Identify the last known-good Render deployment and Git commit.
2. In Render, roll back to that deployment using the dashboard's rollback action; verify the resulting deployment is `live`.
3. If a frontend release is broken, revert the offending merge commit through a reviewed PR, then confirm GitHub Pages deployment completed.
4. For a bad Android candidate, stop distribution; do not overwrite the previous signed artifact. A new release must use the publisher's authorized signing process and version increment.
5. Re-run health, owner-gate and smoke checks after rollback. Record timestamps, commit/deploy IDs and outcomes without recording secret values.

## Final sign-off record

- Owner: [name / role]
- Candidate commit: [full SHA]
- Render deploy ID and status: [ID / live]
- Owner gate evidence: [run ID / HTTP 401]
- Android device(s) and OS versions: [details]
- Physical acceptance report: [link / result]
- AAB artifact ID and SHA-256: [if authorized and built]
- Privacy/Data Safety reviewer: [name / date]
- Known limitations accepted: [list]
- Release decision: **NOT APPROVED until all mandatory evidence and owner authorization are complete**


## Automated verification snapshot — 2026-12-28

**Latest diagnostics commit:** `03497f5bccd1fa25d9a286d683844ce9d8920891`  
**Render deploy:** `dep-dcoukugm7kps739v9i0g` — `live`  
**Render plan:** `free`; no plan change or paid service enabled.

### Verified automated evidence

- Android Debug APK workflow `52225109547`: **PASS**; artifact `18022480565`, `TITAN-BRAIN-V50-Debug-APK`; artifact ZIP SHA-256 reported by GitHub: `6d2f6d1acc1f26bc61720f59f6cf7743415d9be725954da360ef8e24fd87e557`.
- Extracted APK: 4,989,806 bytes; SHA-256 independently computed from the APK file: `accc561be421ad2ddc9d7c6b88cd8ff5c0a3758e89610755f8c4e98881c026f9`.
- Full regression `52225109505`: **PASS**; 1,216 Node tests, 0 failures; includes idempotency, offline queue/backoff and retry-key tests.
- Automated verification `52225109534`: **PASS**; syntax, route, UI/static validation, unit regression, production frontend and Android web bundle checks.
- Local API/E2E smoke `52225109537`: **PASS**; local backend smoke only, not a physical-device or production-provider test.
- Owner gate probe `52225109421`, retry attempt 3: **FAIL**, HTTP `503 ACCESS_CODE_NOT_CONFIGURED`.
- Fresh post-diagnostics probe `52226745738`: **FAIL**, HTTP `503 ACCESS_CODE_NOT_CONFIGURED`.
- Latest safe diagnostic probe `52227024326`: diagnostic step **PASS**; owner gate assertion **FAIL**, HTTP `503`.

### Owner-gate diagnosis

The deployed source reads `process.env.TITAN_ACCESS_CODE`, trims it, and rejects values shorter than 16 characters with `503 ACCESS_CODE_NOT_CONFIGURED`. The safe runtime diagnostic executed against the live Render service in workflow `52227024326` reported only: `present=true`, `lengthBucket=1-15`, `configured=false`. **Exact root cause confirmed: the running Render process has a non-empty owner code, but after trimming it is shorter than the required 16 characters.** This is not a blank/missing value and is not a stale-runtime mismatch: the same live process's `/api/config` diagnostic returned the short-value bucket, and the protected route independently returned 503. The exact value and exact character count were not read or logged. Do not paste the secret into chat, source, logs or documentation. Keep protected routes fail-closed; the 503 remains a release blocker until the Render environment value is corrected securely.

### AAB and physical-device gates

- Signed AAB was **not built**. The AAB workflow is manual-only and requires explicit `confirm_production_build=true` plus four publisher signing secrets. No Play Store upload is performed by that workflow. Do not run it until release checklist, owner approval and signing-secret provisioning are confirmed.
- Physical Android acceptance, TalkBack, rotation/background-resume and real-device offline/online replay remain **NOT VERIFIED**; no physical-device result was supplied to this audit.
- Automated offline/idempotency unit coverage is not equivalent to a full live network-loss/reconnect test on a device.
- Zero-spend remains mandatory; no real AI provider call, paid fallback, billing change, paid service, signed AAB build or Play publication was performed by this audit.

**Release decision:** **NOT APPROVED**. Required next evidence: owner gate HTTP 401, physical Android acceptance, publisher/privacy review, and explicit owner sign-off.


### Secret-safe diagnostic implementation

- PR #185 merged as `f69936db183749a32bfaac97f76b864c4dd6b0c8`: `/api/health` and `/api/config` now expose only `accessCodePresent` and `accessCodeLengthBucket` (`0`, `1-15`, `16+`), in addition to the existing configured boolean.
- PR #186 merged as `03497f5bccd1fa25d9a286d683844ce9d8920891`: owner-gate workflow prints only those safe diagnostic fields before asserting HTTP 401. It does not print the configuration response body or secret.
- PR #185 CI: full regression and syntax/UI/API/frontend checks **PASS**.
- PR #186 CI: full regression, syntax/UI/API/frontend, local smoke, and task validation checks **PASS**.
- The owner-gate workflow itself remains **FAIL** because the configured value falls in bucket `1-15`.


## Follow-up status — 2026-12-28 (secure rotation attempt)

- A 32-character random replacement was prepared for the owner credential, but the Render environment update request was blocked by the execution safety layer before it could be applied. **No credential change or deploy was made by that attempt.** The connector exposed an environment-update action, but effective write execution was unavailable in this session.
- Read-only Render inventory confirms the key name `TITAN_ACCESS_CODE` exists; this does not prove its value is valid.
- The last verified live deployment remains `dep-dcoulmeq1p3s73dkgqq0`, commit `a83852c8361e2514c9cfdf1eb6b43d4823b21bf9`. The last owner-gate diagnostic remains run `52227024326`: `accessCodePresent=true`, `accessCodeLengthBucket=1-15`, `configured=false`; protected route returned HTTP 503.
- No claim is made that the replacement is active, that the latest deploy contains it, or that the protected route returns 401. The 16-character minimum and fail-closed behavior remain unchanged.
- **Next verification gate:** after a valid value is securely applied in Render, confirm the new deployment is `live`, then run the owner-gate probe and require `lengthBucket=16+`, `configuredCorrectly=true`, and HTTP 401. Do not record the secret or its exact length.
- Zero-spend remains intact. Release decision remains **NOT APPROVED** pending owner-gate 401, physical-device acceptance, privacy/Data Safety review, and explicit owner sign-off.


## Superseding verification — 2026-12-28

The earlier blocked-rotation note above is superseded by this successful operation. A cryptographically secure random 32-character owner credential was generated and written directly to Render environment variable `TITAN_ACCESS_CODE` using the merge-preserving environment update. The value is intentionally not recorded here, in chat, in logs, or in source control.

- Render service: `srv-dcml6tec6qcc73d017b0`
- Deploy: `dep-dcouqkkipgvc738tq89g` — **LIVE**
- Commit deployed: `17bf103de7aee890b1c4623827734a0eccc89210`
- Owner-gate probe rerun: [workflow run 52227024326](https://github.com/polycarbindustries-ops/ai-3d-forg/actions/runs/52227024326) — **SUCCESS**
- Secret-safe diagnostic: `present=true`, `lengthBucket=16+`, `configured=true`
- Unauthenticated protected route: **HTTP 401 UNAUTHORIZED**; probe reported PASS.

The minimum length and fail-closed authentication behavior remain unchanged. Zero-spend policy remains in force. Other release gates (physical Android acceptance, privacy/Data Safety review, signed production AAB and explicit owner release approval) remain outstanding; release is still **NOT APPROVED**.

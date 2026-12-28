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

# TITAN BRAIN V50 — Android mobile pilot readiness (50 tasks)

Status: implementation draft; CI must pass before considering this batch validated. Free-only. No paid API, secrets, cloud resources, production deployment or device access.

## Task ledger
1–10: Validate Capacitor app ID, app name, webDir, HTTPS scheme, mixed-content policy, relative Vite base, and build metadata.
11–20: Inspect built HTML asset references; reject root-relative and traversal paths; preserve safe relative and HTTPS CDN references.
21–30: Produce deterministic Android web smoke-check report; identify missing dist index; never overstate APK/device verification.
31–40: Add 50 focused mobile readiness tests covering valid/invalid configuration and asset paths.
41–50: Add Android build scripts, sync ordering, CI Android SDK build, debug APK artifact, and documentation for phone installation.

## Build commands
```sh
npm install --no-audit --no-fund
npm run build:android
npm run check:android-web
npx cap add android
npx cap sync android
```

The repository currently has Capacitor configuration but no committed `android/` platform directory. The CI workflow therefore creates the Android platform from the pinned Capacitor package, builds a debug APK using a free GitHub-hosted runner, and uploads the APK as a workflow artifact. This is a CI packaging check, not a test on the user's physical phone.

## Phone test
After a successful workflow, download the debug APK artifact from GitHub Actions on the Android phone, install it using Android's normal package installer, and test launch, navigation, 3D viewer, image upload, network-dependent generation, and app resume. The user must perform and report the physical-device test.

## Safety and cost boundaries
Mock runner remains offline and review-required. No model provider is invoked. Debug APK is not a Play Store release. No merge or deployment occurs. GitHub-hosted Actions usage is subject to account quotas; do not use paid minutes or enable billing.

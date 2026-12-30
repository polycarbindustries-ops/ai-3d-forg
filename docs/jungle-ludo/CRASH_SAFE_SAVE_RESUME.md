# Crash-safe save/resume and Android manifest capability policy

## jl-088 — crash-safe save/resume
The local save store serializes only game state accepted by the existing versioned codec. It writes a staging snapshot before replacing the primary slot; startup recovery selects the newest valid snapshot and ignores malformed or unsupported records. This protects against interruption between the two writes. The storage adapter is local and dependency-free.

The save-store helper is covered by deterministic round-trip, partial-write recovery, invalid-record and clear tests. It is not yet wired into every gameplay UI lifecycle; manual Android process-kill/resume validation remains required before claiming end-to-end persistence.

## jl-092 — Android manifest capability audit
Run after Capacitor has generated the Android platform:

```sh
npx cap add android
node scripts/check-android-manifest.js
```

The allowlist requires INTERNET for online play and permits ACCESS_NETWORK_STATE. No camera, microphone, location or contacts permissions are requested. Camera, microphone, location, contacts, phone, media/storage and Bluetooth permissions are forbidden unless a separately reviewed product requirement is approved. Cleartext traffic is rejected. The audit is read-only and does not rewrite the generated manifest.

Unit tests use deterministic manifest fixtures to cover accepted permissions, missing requirements, forbidden and unknown permissions, duplicate declarations and cleartext traffic. The checked-in policy does not assert that an Android build or device audit has run; run the CLI against the generated manifest as part of release QA.

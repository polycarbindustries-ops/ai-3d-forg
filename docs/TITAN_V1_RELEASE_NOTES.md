# TITAN BRAIN V50 — v1.0 prototype release notes

## Included
- Unified mobile-first navigation for Home, AI Chat, 3D Studio, AI Agents and Files.
- Three.js GLB/GLTF viewer with touch controls, resize handling and low-memory quality profile.
- Local-first chat history, export/import and offline queue with stable X-Titan-Queue-Id.
- Bounded idempotency for authenticated chat requests (10-minute success window, up to 500 keys).
- Fail-closed owner access gate, request throttling and Emergency Stop.
- Advisory-only provider review and zero-spend policy.
- Automated regression, Android web-bundle validation and release checklist.

## Limitations
- Idempotency is in-memory per process; not global exactly-once across restarts or multiple instances.
- Physical Android acceptance remains a required human test.
- Owner-gate verification must show HTTP 401 after Render deploys a valid secret; HTTP 503 means missing/invalid configuration.
- Image/video generation and provider-backed workflows are not certified for production.
- Debug APK is not a production-signed Play Store artifact.
- Dedicated Play Store icon/splash assets were not found in tracked files during this audit; add and verify before submission.

## Release gates
CI and regression pass on the exact commit; physical Android acceptance and APK hash match; Render deploy commit matches tested backend; owner gate returns 401; signed production AAB built using protected secrets; privacy/Data safety/target audience/content rating/permissions/store listing reviewed; zero-spend/security review and explicit owner approval recorded.

## Rollback
Follow TITAN_OWNER_SETUP_AND_ROLLBACK.md. Never disable authentication or paid-usage guards during rollback.


## Follow-up verification status — 2026-12-28

The secure owner-credential rotation was not applied: the Render environment update request was blocked before execution by the session safety layer. No credential change or deploy resulted. The latest verified owner-gate probe is still run [52227024326](https://github.com/polycarbindustries-ops/ai-3d-forg/actions/runs/52227024326): presence=true, length bucket=1-15, configured=false, protected route HTTP 503. Keep the 16-character minimum and fail-closed gate. Do not mark owner-gate release criteria complete until a later live probe shows bucket 16+, configuredCorrectly=true, and HTTP 401. Release remains NOT APPROVED.


## Owner-gate verification — 2026-12-28

A cryptographically secure random 32-character `TITAN_ACCESS_CODE` was generated and stored directly in Render without recording the value in source control, logs, or handoff documents. Render deploy `dep-dcouqkkipgvc738tq89g` is LIVE. The owner-gate probe rerun [52227024326](https://github.com/polycarbindustries-ops/ai-3d-forg/actions/runs/52227024326) succeeded: secret-safe diagnostic reported present=true, length bucket=16+, configured=true, and the unauthenticated protected route returned HTTP 401 UNAUTHORIZED. The minimum length and fail-closed behavior remain intact. Overall release remains NOT APPROVED pending the other release gates.

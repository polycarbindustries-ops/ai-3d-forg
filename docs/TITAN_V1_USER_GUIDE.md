# TITAN BRAIN V50 — v1.0 prototype user guide

## Start
1. Open the published web app or install a Debug APK from a verified GitHub Actions artifact.
2. Wait for the workspace to load. Local/demo areas may work while the backend is unavailable.
3. Use navigation to open Home, AI Chat, 3D Studio, AI Agents or Files.

## 3D Studio
- Enter a prompt to inspect the local preview workflow.
- Upload a compatible GLB/GLTF file to preview an existing model.
- Use one finger to rotate and two fingers for supported zoom/pan gestures.
- Download is available only when a model is loaded.
- Image-to-3D depends on server availability and verified provider quota. Do not repeatedly retry quota errors.

## AI Chat and local history
- History and queued requests are stored locally when history is enabled.
- Export a workspace backup before clearing app storage or reinstalling.
- Import only JSON exports you trust.
- Provider calls remain locked unless the operator configures the protected backend and confirms zero-cost eligibility.
- A pending/offline message is not a completed AI response. Restore connectivity and allow the retry policy to run.

## Owner access
Only authorized operators should use the private access-code field. The code is stored in that browser's local storage and sent to protected routes. Never share it in screenshots or messages. Missing server configuration must fail closed.

## Troubleshooting
- Blank/stuck page: close and reopen; verify internet; refresh the web app.
- Backend unavailable: allow Render to wake, then retry once. Local/demo tools may remain available.
- Model does not load: try a small valid GLB/GLTF and check network/device memory.
- Queue remains pending: confirm connectivity and backend health; do not create duplicate prompts to force retries.
- Lost local history: restore from a previously exported workspace file if available.

## Known limitations
This is a prototype, not a certified production AI service. Provider availability, offline persistence, cross-process deduplication and physical-device compatibility require acceptance evidence. Debug APK is not a Play Store release.

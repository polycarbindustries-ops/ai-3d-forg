# TITAN BRAIN V50 — Task 08: Authenticated Frontend Session Client

Date: 2026-12-26

## Scope
- Added a browser API client that holds a signed bearer token in JavaScript memory only.
- Adds Authorization headers to protected API calls, clears session on HTTP 401, and surfaces Emergency Stop (423).
- Restricts model downloads to the configured backend origin and protected /api/models/ route; downloads as authenticated Blob URLs for the Three.js viewer.
- Added Owner Security Panel for owner status, audit read, temporary scoped permission grants, Emergency Stop and acknowledged reset.
- Added token sign-in field (password input), sign-out, refresh and bounded grant duration (1–1440 minutes).
- Token is never persisted to localStorage/sessionStorage, never written to logs, and cleared from the input after import.
- The browser does not issue tokens, store the HMAC signing secret, or validate owner identity. The backend remains authoritative.

## Important limitations
- An owner token must be minted by a separately trusted issuer/admin process; no token issuer or login service is added.
- The frontend token format check is syntax-only. Cryptographic signature, issuer, audience, expiry and exact owner subject are verified only by the backend.
- Browser memory session is cleared on reload/tab close; this is intentional.
- Task 07 backend auth configuration is not yet configured in Render, so production health may report authenticationConfigured=false and protected routes will fail closed with HTTP 503 until owner-approved secure environment configuration is performed.
- Permission grants, Emergency Stop state and audit records remain in-memory on the backend and reset on process restart.
- Existing unauthenticated health check remains public. Legacy text-to-3D UI endpoint is not changed; its API route remains unsupported in the current backend.
- The current Owner Security Panel is a control surface, not an identity provider or account-recovery mechanism.

## Verification
- Node built-in unit tests cover token shape, bearer header attachment, unsafe path rejection, 401 clearing, 423 handling and authenticated model download.
- GitHub Actions runs npm test and npm run build on this Task 08 draft branch only.

## Safety boundary
No main merge, production deployment, Render environment changes, secrets, HF inference, paid services, or spend.

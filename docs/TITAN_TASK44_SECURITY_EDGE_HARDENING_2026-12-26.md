# TITAN TASK 44 — Security Edge Hardening
Date: 2026-12-26
Branch: `titan-v50/task-44-security-edge-hardening`
Status: Implementation in draft branch; CI verification pending.

## Changes
- Added `server/security/httpHardening.js` with reusable response-security headers, strict canonical HTTPS API-origin validation, and a generic public error envelope.
- Applied defensive headers to every backend response: nosniff, frame denial, restrictive API CSP, no-referrer, restrictive browser permissions, no-store, and same-origin opener policy.
- HSTS is emitted only when both `NODE_ENV=production` and `TITAN_ENABLE_HSTS=true`; this must only be enabled after the hosting edge is confirmed to enforce HTTPS and the full subdomain scope is safe.
- Generated GLB URLs now use `TITAN_PUBLIC_API_ORIGIN`, validated as an HTTPS origin, rather than reflecting untrusted Host / X-Forwarded-Proto request headers. Default is the current Render backend origin; set the variable to the canonical API hostname before a domain change.
- Public health endpoints now return only `{success:true,status:"ok"}`; provider names, deployment details and auth configuration state are no longer exposed there.
- JSON request-body parsing now checks declared and streamed byte limits, avoids repeated string concatenation, rejects empty bodies and malformed JSON.
- Added explicit CORS preflight support for PUT and DELETE, matching existing owner admin routes; the origin allowlist remains in force.
- Added Node HTTP server request/header/keep-alive timeouts and a header-count cap.
- Unexpected backend failures now return a generic error envelope; raw exception messages are not reflected to callers or written to the request error log.

## Configuration
- `TITAN_PUBLIC_API_ORIGIN`: optional canonical HTTPS origin, e.g. `https://api.example.com`; no path, query, fragment, credentials or nonstandard port.
- `TITAN_ENABLE_HSTS=true`: optional; only effective in production. Enable only after confirming HTTPS redirection/termination and subdomain coverage at the hosting edge.
- Existing CORS origin variables remain unchanged.

## Limitations / follow-up
- These headers protect API responses; the GitHub Pages frontend needs its own host-level security headers and CSP policy.
- HSTS is opt-in and was not enabled in any hosting environment.
- CORS is not authentication. Existing route authentication remains required.
- This does not yet solve provider-download SSRF/redirect validation, distributed rate limiting, upload content sniffing, plugin sandboxing, durable object storage or production deployment posture. Those remain later tasks from Task 43.
- Request timeouts are process-level Node server settings; upstream Render/proxy limits must be aligned and verified.
- No live security scan, staging test, deployment setting change or production request was performed.

## Validation
- Added unit tests for origin validation, security headers, HSTS gating and generic error output.
- Task CI workflow runs the complete unit/integration suite and production build.

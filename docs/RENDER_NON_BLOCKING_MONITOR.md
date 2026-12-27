# Render non-blocking health monitor

The Render deployment is an independent dependency. A cold start, pending deployment, timeout, or temporary HTTP error must not block frontend work, unit tests, production builds, Android bundle builds, or Pages deployment.

## Automated behavior

- `scripts/render-health-monitor.js` performs four bounded attempts by default.
- It checks `/health`, `/api/health`, `/api/providers`, safe `/api/config` diagnostics, GitHub Pages CORS preflight to `/api/chat`, and the published Pages HTML.
- A configuration diagnostics HTTP 503 is treated as a responding endpoint, not as a failed deployment. The body must still declare advisory-only policy and no auto-apply.
- A backend timeout or unavailable endpoint is reported as **Pending / Retrying**. The monitor exits successfully so it cannot cancel or gate other build jobs.
- The scheduled workflow retries every 15 minutes and also runs after relevant pushes to `main`.
- When all checks respond correctly, the workflow summary records **Verified**.
- This monitor never invokes model generation endpoints and never calls Gemini, Cloudflare, Hugging Face, or other provider APIs.

## Optional repository variables

The workflow uses safe defaults. These optional GitHub Actions repository variables may override endpoints without adding secrets:

- `TITAN_RENDER_BASE_URL`
- `TITAN_PAGES_URL`
- `TITAN_FRONTEND_ORIGIN`

No API key or credential is needed for these health checks.

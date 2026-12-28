# TITAN owner setup and rollback runbook

## Render owner access setup
1. Open the Render dashboard for the TITAN backend.
2. Open the service Environment settings.
3. Add TITAN_ACCESS_CODE with a private random value of at least 16 non-whitespace characters (32+ recommended).
4. Save and trigger Manual Deploy → Deploy latest commit.
5. Wait for deployment status LIVE. An in-progress deploy is not evidence of successful configuration.
6. Send an unauthenticated POST to a protected route from an authorized test environment. Expected after configuration: HTTP 401 UNAUTHORIZED. Missing/short configuration: HTTP 503 ACCESS_CODE_NOT_CONFIGURED.
7. Enter the same code only in the app's private owner access field. Never send it in chat, issues, logs, source code or screenshots.

## Secret hygiene
- Never commit owner code, provider keys, keystore, passwords or signing material.
- Use Render Environment/Secrets and GitHub Actions Secrets only.
- Rotate the owner code after suspected disclosure.
- Never disable the gate to make a test pass.
- Keep provider integrations disabled unless genuinely free quota is independently verified.

## Release rollback
1. Stop release promotion; do not upload or publish an unapproved AAB.
2. Identify the last known-good Render deployment and commit SHA.
3. Use Render rollback/redeploy controls to restore that exact deployment; record deployment ID and operator.
4. Verify /health and /api/health return HTTP 200.
5. Verify owner gate remains fail-closed: configured unauthenticated protected POST returns 401; missing configuration returns 503.
6. If client regression occurs, restore the last accepted web/Android artifact and verify SHA-256.
7. Record incident time, affected commit/deploy, rollback target, smoke results and owner approval.

Do not roll back by weakening authentication, deleting secrets or enabling paid provider fallback.

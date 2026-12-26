# TITAN BRAIN V50 — Task 07 Secure Backend Route Integration

## Implemented on this draft branch
- Instantiates the Task 06 trusted JWT verifier and Task 05 control plane in the backend security layer.
- Protected API routes require a valid bearer token whose subject exactly matches the configured owner subject.
- Exact, short-lived permission grants are required for agent planning, model generation, and generated-model downloads.
- Adds owner-only endpoints to grant/revoke route permissions, activate/reset Emergency Stop, and inspect security status/audit events.
- Keeps health checks and CORS preflight public; adds Authorization to allowed CORS request headers.
- Registers protected executions with the control plane and finishes them in finally/stream lifecycle handlers.
- Passes AbortSignal to generated-model download fetches and checks cancellation after provider inference returns.
- If authentication configuration is missing or invalid, protected routes fail closed with HTTP 503; the server can still start and public health reports authenticationConfigured=false.
- Test-only server import suppresses listening when NODE_ENV=test; production behavior is unchanged.

## Protected route map
- POST /api/agent/plan -> agentPlan
- POST /api/agent/generate -> modelGenerate
- POST /api/image-to-3d -> modelGenerate
- POST /api/image-to-3d-textured -> modelGenerate
- GET /api/models/:id -> modelDownload

Owner administration endpoints:
- POST /api/admin/permissions with { route, ttlMs }
- DELETE /api/admin/permissions/:grantId
- POST /api/admin/emergency-stop
- POST /api/admin/emergency-stop/reset with { acknowledged: true }
- GET /api/admin/security/status
- GET /api/admin/security/audit

## Operational setup
Before deploying this branch in a separate staging environment, configure these protected server-side values in the host's secret manager:
- TITAN_OWNER_SUBJECT
- TITAN_AUTH_HS256_SECRET (minimum 32 bytes; generate securely outside source control)
- TITAN_AUTH_ISSUER
- TITAN_AUTH_AUDIENCE
- TITAN_AUTH_MAX_LIFETIME_SECONDS (optional, 60–900; default 900)

Do not put real secrets in source files, frontend variables, commits, chat, or GitHub Actions logs. No production environment settings were modified.

## Important limitations and follow-up
- This is an owner-only first integration. General users are intentionally denied until a later design adds subject-bound permission grants and a proper user/session issuance flow.
- Task 05 permission grants are in-memory and global to the configured owner control plane; they disappear on restart. Audit entries and Emergency Stop state also reset on restart.
- Emergency Stop aborts registered backend signals and aborts model-download fetches. The current Gradio Client predict call does not expose a verified cancellation mechanism here; a provider inference already running may continue upstream until it returns. The backend checks the stop signal after inference and will not proceed to download/save the result.
- Existing frontend does not yet obtain or attach a bearer token. Protected UI actions therefore require a future authenticated client integration.
- No login/token-issuance endpoint was added; this adapter validates tokens issued by a trusted external process/provider.
- No production routes on main, Render settings, secrets, HF inference, paid services, deployment, or merge were changed.

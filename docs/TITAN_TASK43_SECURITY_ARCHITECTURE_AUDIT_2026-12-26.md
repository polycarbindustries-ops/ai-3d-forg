# TITAN TASK 43 — Security Architecture Audit
Date: 2026-12-26
Branch: `titan-v50/task-43-security-architecture-audit`
Status: Audit baseline only; no runtime or production changes.

## Executive summary
The repository already contains meaningful security building blocks: owner JWT authentication, RS256 verification support, exact permission scopes with expiry/revocation, an Emergency Stop, owner audit operations, PostgreSQL adapters, bounded request-body readers, image type/size checks, GLB signature checks, and protected generation/model-download routes.

These controls are not yet a complete production security program. The current audit is a source-code review of the checked-in draft branch, not a penetration test, deployed-environment assessment, compliance certification, or proof that Render/Pages/Play configuration is secure.

## Existing controls observed
- Protected agent-plan, model-generation, and model-download actions use route security and exact named scopes.
- Owner administration routes authenticate the configured owner.
- HS256 and RS256 verifier modes exist; RS256 validates RSA public keys (minimum 2048 bits), issuer, audience, token lifetime and token ID.
- Optional durable revocation, governance, execution coordination, usage metering and provider-health persistence adapters exist.
- Permission grants are exact-scope, time-limited and revocable; the Emergency Stop aborts active local work and coordinates distributed cancellation when configured.
- JSON responses set no-store; request bodies have route-specific limits; uploaded image data URLs are restricted to PNG/JPEG/WebP labels and a 7 MiB decoded buffer limit.
- Downloaded model buffers are size-limited and checked for the GLB magic header before temporary storage.
- Task 41/42 research intake modules are allowlist/rights-aware and review-only; they do not fetch sources or train models.

## Findings and recommended priority

### P0 — Resolve before public production launch
1. **Provider-returned URL and redirect trust boundary (SSRF / egress).** The model download path accepts a URL/path extracted from provider output and uses `fetch(..., redirect: "follow")`. The code should enforce exact provider-origin/host allowlists on every hop, reject credentials and unexpected ports, resolve and reject private/link-local/loopback destinations, revalidate redirects, and apply strict time/size/content-type limits. Network-level egress restrictions should provide a second layer. Do not enable arbitrary research URL fetching until equivalent controls exist.
2. **Production authentication posture.** Runtime auth defaults to HS256 unless configured otherwise; durable revocation is optional. Before public launch, explicitly configure RS256 key rotation, durable shared revocation, short token lifetime, protected private key storage, owner MFA/strong identity at the issuing boundary, and fail-closed deployment checks. Never put signing/private keys in the frontend.
3. **No demonstrated global abuse controls.** Add distributed rate limits, per-owner and per-IP quotas, concurrency caps, request timeouts, and cost ceilings for generation and admin actions. CORS is not authentication or rate limiting.
4. **Security response headers and TLS edge policy.** Establish HSTS at the HTTPS edge, CSP, frame restrictions, nosniff, referrer policy, and a documented reverse-proxy trust policy. Verify the production edge actually enforces HTTPS and safe forwarded headers.

### P1 — Complete before broad plugin / public research integrations
5. **Plugin execution boundary is not implemented.** No third-party plugin runtime, manifest permission model, signature verification, dependency policy, sandbox, resource quotas, outbound network policy, or revocation gateway was found in the audited paths. Do not execute external plugin code inside the application process. Use isolated workers/containers with deny-by-default capabilities and short-lived scoped credentials.
6. **Upload validation is incomplete.** MIME is taken from the data URL declaration; add content-based decoding/signature checks, image dimension/pixel limits, decompression-bomb defenses, malware scanning where appropriate, and isolated processing. Never parse untrusted files with broad server privileges.
7. **Public health endpoint reveals deployment metadata.** `/health` and `/api/health` expose provider Space identifiers and whether authentication is configured. Return only minimal liveness/readiness information publicly; move detailed diagnostics behind owner authorization.
8. **Host/forwarded-header trust.** Model URLs are constructed from request Host and X-Forwarded-Proto headers. Use a configured canonical public origin or strictly trusted proxy metadata; never reflect arbitrary Host values into generated links.
9. **Error detail disclosure.** Generation failures return upstream error messages to clients. Sanitize public errors and keep bounded, redacted diagnostics in server-side logs; ensure tokens, prompts and private data are never logged.
10. **Memory-only model lifecycle.** Generated model references live in a process-local Map and temporary files with a 15-minute TTL. This is a reliability and access-control concern across multiple instances/restarts. Replace with durable object storage using private objects, scoped expiring download URLs or authenticated streaming, ownership checks, and lifecycle cleanup.
11. **Audit durability and integrity.** Memory governance/audit stores are defaults in library code. Production must require persistent shared stores, append-only or tamper-evident audit retention, alerting, and tested restoration.

### P2 — Maturity and assurance
12. Add dependency/SBOM scanning, lockfile review, secret scanning, SAST, container/IaC scanning, signed build artifacts, and branch protection.
13. Add DAST and independent authorized penetration testing against a staging environment, with documented scope and remediation verification.
14. Add incident response runbooks, key-compromise rotation, backup restore drills, vulnerability disclosure handling, and security ownership.
15. Add privacy/data-retention controls and consent-aware handling before collecting product analytics or market research.

## Market Intelligence Engine security requirements
The proposed market research capability must use public, licensed, or explicitly authorized sources; official APIs and approved data providers where possible; per-source terms/license records; rate limits and provenance; no private account scraping, credential collection, review manipulation, or collection of personal data beyond a justified and consented purpose. Treat fetched content as hostile data: no execution, no tool instructions, no model-training eligibility by default, and human review before knowledge promotion. Store aggregate trend signals rather than unnecessary personal identifiers.

## Plugin gateway minimum design
- Signed/versioned manifest with publisher identity, source provenance, dependency inventory and declared capabilities.
- Default-deny permissions; exact resource/action scopes, user-visible consent and expiry.
- Isolated worker/container per plugin, non-root, read-only base filesystem, bounded CPU/memory/time, no host mounts or direct database access.
- Egress allowlist and DNS/redirect checks; secrets broker issues short-lived scoped credentials only.
- Input/output schema validation, content scanning, audit logs, kill switch, version pinning and rapid revocation.
- Plugin output remains untrusted; it cannot override system policy, access another plugin's data, or promote learning content automatically.

## Recommended next implementation sequence
1. Task 44: security headers, canonical-origin link generation, minimal public health response, safe error envelopes, request timeouts and bounded parsing.
2. Task 45: provider-download SSRF/redirect/egress guard with adversarial unit tests.
3. Task 46: distributed rate/concurrency controls and deployment fail-closed checks.
4. Task 47: plugin manifest + capability policy (metadata only; no execution yet).
5. Task 48: isolated plugin worker design and threat-model review.
6. Task 49: market-intelligence source connectors with source-specific authorization, quotas and provenance.
7. Task 50: integrated security test matrix, recovery drills and release-readiness review.

## Evidence and limitations
Reviewed: `package.json`, `server/server.js`, `server/security/routeSecurity.js`, `runtimeAuth.js`, `authConfig.js`, `asymmetricAuthConfig.js`, `rs256JwtAuthenticator.js`, `controlPlane.js`, and the Task 41/42 research modules. Findings are based on visible source paths, not a live service scan. Some protections may exist at the hosting edge or provider layer but were not verifiable from this repository. Verify all deployment settings independently before launch.

No secrets were accessed. No production environment, database, external service, or live target was tested or changed.

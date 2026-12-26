# TITAN BRAIN V50 — Task 06 Trusted Authentication

## Implemented on this draft branch
- Server-only configuration loader requiring an exact owner subject, HS256 signing secret, issuer, and audience.
- Strict HS256 JWT verifier using Node's built-in crypto module and timing-safe signature comparison.
- Required subject, issuer, audience, issued-at and expiry claims; optional not-before validation.
- Maximum token lifetime capped at 15 minutes and small bounded clock skew.
- Strict Bearer authorization header parsing and token-size limit.
- Minimal identity result: authenticated + subject only. Arbitrary roles/claims are not trusted.
- Runtime factory that passes the trusted authenticator and configured owner subject into the Task 05 control plane.
- Automated tests use a test-only signing secret and synthetic tokens; no real credentials are stored.

## Required server configuration
Set these values only in the hosting provider's protected environment-variable/secret settings:
- TITAN_OWNER_SUBJECT
- TITAN_AUTH_HS256_SECRET
- TITAN_AUTH_ISSUER
- TITAN_AUTH_AUDIENCE
- TITAN_AUTH_MAX_LIFETIME_SECONDS (optional; defaults to 900, allowed range 60–900)

Generate the signing secret outside source control with a cryptographically secure random generator. Do not put real secrets in GitHub files, commits, chat messages, client-side JavaScript, or build-time Vite variables. Never reuse the Hugging Face token as the JWT signing secret.

## Important deployment and integration limits
- No production environment variables were added or changed.
- No authentication endpoint, password login, user database, token-issuance endpoint, or UI was created. Tokens must be issued by a separately trusted identity provider or secure administrative process.
- The adapter validates bearer tokens but does not create identities or issue tokens.
- This module is not wired into existing production HTTP routes in Task 06. Existing generation endpoints therefore remain unauthenticated until a separately reviewed route-integration task is completed.
- No changes to server/server.js, frontend code, Render settings, secrets, GitHub Actions permissions, main branch, or production deployment.
- A valid HMAC token proves possession of the signing secret, not a human's identity by itself. Protect secret custody, rotation, issuance, revocation, and recovery before production.
- HMAC uses a shared secret. A future external identity provider using asymmetric JWT signatures (for example RS256/ES256) may be preferable where issuer and API should not share signing secrets.

## Test scope
Tests cover configuration failures, exact owner subject, token parsing, signature tampering, algorithm allow-list, issuer/audience, expiry, not-before, lifetime ceiling, runtime factory, and Task 05 control-plane compatibility.

# TITAN BRAIN V50 — Task 10: Asymmetric Authentication Architecture

Date: 2026-12-26

## Implemented
- RS256 JWT signing and verification using Node built-in crypto; no new dependency.
- Split configuration loaders: API verifier loads only TITAN_AUTH_PUBLIC_KEY_PEM; trusted issuer loads only TITAN_AUTH_PRIVATE_KEY_PEM.
- Exact owner subject, issuer, audience, key ID (kid), iat, exp, optional nbf, max lifetime, clock skew and token-size validation.
- RSA keys must be at least 2048 bits. Algorithm allow-list is RS256 only; JWT type and exact kid are required.
- Minimal trusted principal returned: authenticated + subject.
- Added a private-key issuer utility and interactive-terminal-only CLI. No token is logged or persisted.
- Tests use ephemeral in-memory RSA key pairs only.

## Configuration model
API/backend protected environment:
- TITAN_AUTH_MODE=RS256
- TITAN_OWNER_SUBJECT
- TITAN_AUTH_ISSUER
- TITAN_AUTH_AUDIENCE
- TITAN_AUTH_KEY_ID
- TITAN_AUTH_PUBLIC_KEY_PEM
- TITAN_AUTH_MAX_LIFETIME_SECONDS (optional, 60–900)

Trusted issuer only:
- TITAN_OWNER_SUBJECT
- TITAN_AUTH_ISSUER
- TITAN_AUTH_AUDIENCE
- TITAN_AUTH_KEY_ID
- TITAN_AUTH_PRIVATE_KEY_PEM
- TITAN_AUTH_MAX_LIFETIME_SECONDS (optional, 60–900)

Private key must remain in a separate protected secret manager/environment accessible only to the issuer. Never add it to Render backend, browser code, Vite variables, GitHub, chat or logs. Public key may be installed on API. This task does not generate or provision production keys.

## Rotation and operational limits
- Key ID supports explicit active-key selection, but this first version accepts one configured active public key only. Multi-key JWKS/key-ring overlap and staged rotation are future work before production.
- No token revocation database or persistent jti replay protection. Short lifetime and key rotation are containment controls.
- Existing HS256 mode remains for backward compatibility. Migration requires separately approved key provisioning and environment changes.
- Control-plane grants, audit records and Emergency Stop remain in-memory.
- CLI refuses redirected/captured output, but cannot prevent terminal recording or screen capture.
- Issuer proves possession of issuer private key, not human identity. Human access control to issuer environment remains external.

## Verification
- Isolated Task 10 GitHub Actions workflow runs full tests and Vite build on draft branch.
- Tests cover key separation, valid verification, tampering, wrong kid, algorithm confusion, wrong audience, expiry, lifetime, weak keys, malformed token and CLI safeguards.

## Exclusions
No main merge, production deployment, Render environment changes, production key generation/rotation, paid services, HF inference or spend.

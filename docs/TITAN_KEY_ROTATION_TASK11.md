# TITAN BRAIN V50 — Task 11: Key Rotation & Secure Session Lifecycle

Date: 2026-12-26

## Implemented
- RS256 verifier supports a bounded key ring configured with TITAN_AUTH_PUBLIC_KEYS_JSON, mapping key IDs (kid) to public-key PEM values.
- Old and new public keys can overlap during a staged rotation. Unknown key IDs, malformed key rings, weak RSA keys and private-key PEM values fail closed.
- Existing single-key TITAN_AUTH_PUBLIC_KEY_PEM remains compatible.
- Verified principal includes token ID, signing key ID and expiry.
- JWT requires a non-empty jti. Optional revocation adapter is consulted during authentication; adapter errors fail closed.
- Added a revocation-store contract and in-memory test/development adapter with expiry cleanup.

## Safe rotation procedure
1. Generate a new RSA key pair in an approved secret manager (not in source/chat).
2. Add the new public key under a new kid while retaining the old public key in TITAN_AUTH_PUBLIC_KEYS_JSON.
3. Configure issuer with the new kid and corresponding private key; issue short-lived tokens.
4. Verify new and still-valid old tokens during overlap.
5. Wait at least the maximum token lifetime plus clock skew, then remove the old public key.
6. Keep private keys exclusively in the issuer secret manager; never expose them to API/frontend/repository.

## Revocation boundary
- The included memory adapter is only for tests/development and loses state on restart.
- Production immediate revocation requires a durable, shared database-backed adapter implementing revoke(jti, exp) and isRevoked(jti), with expiry cleanup and atomic consistency. No database/provider was selected or provisioned in this task.
- createRs256JwtAuthenticator accepts an injected adapter and fails closed if the adapter errors. Without an adapter, token revocation is not enabled; short expiry remains the fallback.
- Existing route security runtime does not inject a durable adapter. Do not claim production revocation or immediate logout.
- Control-plane permissions, audit and Emergency Stop remain in-memory.

## Verification and exclusions
- Added deterministic tests for overlapping keys, malformed rings, revocation, expiry and store failure.
- Draft branch only. No real key generation, secret provisioning, production env changes, external IdP/database, deployment, main merge, paid service or HF inference.

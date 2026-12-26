# TITAN BRAIN V50 — Task 09: Secure Owner Token Issuance & Session Bootstrap

Date: 2026-12-26

## Implemented
- Added a server-side Node.js token issuer utility in scripts/issue-owner-token.js.
- Added reusable issueOwnerToken() using Node crypto HS256.
- Claims derive only from server-side configuration: exact owner subject, issuer, audience; iat, exp and random jti are included.
- Default lifetime is 300 seconds (5 minutes), bounded by the existing backend maximum of 60–900 seconds.
- Uses the Task 06 strict configuration loader and JWT format.
- CLI refuses redirected/captured stdout. Token is emitted only to an interactive terminal; status text goes to stderr.
- No HTTP token-issuance endpoint, password form, browser-side signer, new dependency, or secret storage.
- Tests cover verifier compatibility, owner claims, expiry, invalid config/TTL, and CLI output safeguards.

## Safe operating model
1. A trusted administrator must provision the exact owner subject, issuer, audience and a cryptographically random 32+ byte HS256 secret through a protected hosting secret manager.
2. A trusted, access-controlled administrative environment with Node.js and those protected environment variables may run the issuer in a private interactive terminal.
3. Copy the short-lived token directly into the TITAN owner sign-in field. Never paste it into chat, source files, tickets, shell commands, screenshots or logs.
4. Token expires after five minutes by default. Re-issue when required. Sign out clears the browser's in-memory copy.

The script does not create/provision the signing secret and does not authenticate the human operator. Access to the environment and secret manager is the trust boundary. Never run on an untrusted/shared device or expose output to terminal recording.

## Security limitations
- Controlled single-owner HMAC bootstrap, not a general identity provider or multi-user login.
- HS256 secret is shared by issuer and API. Prefer a trusted identity provider with asymmetric signing (RS256/ES256) long-term.
- jti is an identifier only; backend does not persist used-token IDs or support immediate per-token revocation. Expiry and signing-secret rotation are current containment controls.
- Task 05 grants, audit log and Emergency Stop latch remain in-memory and reset on server restart.
- Issuer does not write files, modify hosting secrets, call external services or deploy.
- No production secrets configured. Protected routes continue to fail closed with 503 until separately provisioned.
- Task 08 frontend keeps token in memory only and clears it on reload/tab close or sign-out.

## Verification
- Node built-in tests validate claims and interoperability with Task 06 verifier.
- Isolated Task 09 GitHub Actions workflow runs full tests and Vite build on this draft branch.

## Explicit exclusions
No main merge, production deployment, Render settings changes, secret creation/rotation, account/permission changes, paid services, HF inference or spend.


CI trigger note: This documentation commit is an intentional follow-up push so the branch-scoped workflow can run after the workflow file is present on the branch.

# TITAN BRAIN V50 — Task 47: Plugin Manifest & Capability Policy

Date: 2026-12-26
Branch: `titan-v50/task-47-plugin-capability-policy`

## Objective
Define a default-deny, versioned plugin metadata contract and exact capability grant evaluator before any plugin execution system is considered.

## Changes
- Added `server/security/pluginCapabilityPolicy.js`.
- Validates schema version, plugin ID, semantic version, publisher metadata, HTTPS source provenance, license declaration, SHA-256 content digest, Ed25519 signature descriptor, dependencies, exact requested scopes, egress host list, and bounded resource quotas.
- Rejects wildcard scopes, unknown top-level fields, nested executable payload fields, excessive manifest size, invalid URLs, and unsafe quota ranges.
- Capability grants must match the exact plugin ID and version, carry explicit owner approval and consent ID, expire within 30 days, and be a subset of requested scopes and egress hosts.
- Missing grants default to deny.
- Manifest signature and publisher are explicitly marked unverified. A descriptor is not cryptographic verification.
- The validator outputs `executionEnabled: false`; the evaluator approves metadata policy only, never plugin execution.

## Important limitations
- No plugin code is downloaded, loaded, executed, installed, or sandboxed.
- Ed25519 signatures are not verified yet; publisher key discovery, trust-root management, revocation, and provenance attestation verification remain future work.
- Egress hostnames are metadata only. DNS/IP pinning, network egress enforcement, redirect controls, and runtime quotas belong to the isolated worker/security gateway design in Task48.
- License and publisher claims are declarations requiring independent review; validation does not establish legal rights or publisher identity.
- No production changes, database migrations, merges, deployments, paid services, or secret changes were performed.

## Verification
Final GitHub Actions run: `51950373023` — success. All unit/integration tests passed and `npm run build` succeeded.

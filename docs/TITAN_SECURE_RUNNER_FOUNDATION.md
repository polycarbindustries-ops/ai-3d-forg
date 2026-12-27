# TITAN V50 Secure Runner Foundation

This branch adds a testable runner core, not a provisioned always-on worker.

## Implemented
- AES-256-GCM authenticated encryption for persisted queue state; 32-byte key supplied only through a deployment secret/environment variable.
- Atomic encrypted-state file replacement with restrictive file permissions.
- Maximum 10 concurrent handlers, maximum 3 attempts, exponential retry delay.
- Explicit handler allowlist: task records can name only handlers registered by trusted application code; no arbitrary shell or downloaded code execution.
- Dependency gating and truthful PASSED / FAILED / BLOCKED states. A missing handler is BLOCKED, never a success.
- Unit tests for encryption/tamper detection, concurrency cap, missing handler behavior and retry cap.

## Important execution boundary
This runner executes registered deterministic handlers. It does not autonomously author code or turn arbitrary backlog descriptions into implementations. AI coding requires a separately provisioned, sandboxed agent runtime and a secure provider connection. No provider API, credentials, paid compute, persistent host, production database or deployment is configured by this change.

## Run locally
`node --test tests/unit/secureTaskRunner.test.js`

Set `TITAN_RUNNER_KEY` only in the host's secret manager; never commit it or paste it into chat. Use 32 random bytes encoded as 64 hex characters or base64. Do not enable production writes or main-branch merges from the runner.

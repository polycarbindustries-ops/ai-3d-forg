# TITAN V50 — Docker Sandbox Execution Adapter

## Implemented
- A Docker runner with no caller-supplied command or shell.
- Requires a locally available image pinned by immutable SHA-256 digest; `--pull=never` prevents automatic downloads.
- Uses `--network=none`, read-only container root, dropped Linux capabilities, no-new-privileges, non-root UID, PID/memory/CPU limits, bounded timeout, and a writable mount limited to the task workspace.
- Runs only Node's fixed test-discovery command: `node --test`.
- Uses a minimal environment and bounded output; reports PASSED, FAILED, TIMEOUT, or BLOCKED.
- Rejects symlink workspaces and unsafe Docker mount paths.

## Operational requirements and limitations
- This adapter is not connected to the task worker or coding runtime yet.
- It has not run an actual container in CI; tests use an injected fake process adapter to validate argument construction and outcome mapping.
- An operator must provision and verify Docker Engine, a reviewed image digest, and host daemon policy before use.
- Docker daemon access is privileged. Container flags are defense-in-depth, not a formal security boundary against kernel/container-runtime vulnerabilities.
- The test command executes repository test code. Only use disposable workspaces and reviewed images; do not mount secrets or production data.
- No network, provider API, paid service, main-branch merge, or deployment is enabled.

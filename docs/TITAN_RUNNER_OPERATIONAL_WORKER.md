# TITAN BRAIN V50 — Operational Worker

## What this adds
- Node.js worker entrypoint with single-process lock, encrypted state loading, interrupted-task recovery, health status, polling, graceful stop, and one-cycle mode.
- An explicit allowlist of fixed repository validation handlers: unit tests, Vite build, and runner tests. No arbitrary shell command or task-supplied code is executed.
- Queue writer that accepts only registered handler names and stores queue state using the AES-256-GCM state envelope.
- Serialized persistence updates to prevent concurrent task callbacks from racing encrypted-state replacements.
- Race-safer stale-lock recovery using an atomic rename claim, plus cleanup of temporary encrypted-state files after failed replacements.
- Automated tests for handler allowlisting and real runner-test execution.

## Requirements
- Node.js 22+
- Repository dependencies installed with npm install
- A private 32-byte key in TITAN_RUNNER_KEY (64 hex characters or base64 encoding of exactly 32 bytes). Generate locally with a trusted password manager or openssl rand -hex 32; never commit it or paste it into chat.
- Writable local disk for .titan-runner/. Back up the encrypted state file securely.

## Run locally (Windows)
1. From the repository root, run PowerShell: `./scripts/setup-titan-runner.ps1`. It checks Node.js 22+, installs dependencies, creates a private per-user runner key if missing, enqueues a unit-test task followed by a build task, and runs that smoke batch. The key is not printed or committed.
2. To keep polling afterward, open a new PowerShell session and run `npm run runner:worker`.

## Run locally (manual)
1. Set TITAN_RUNNER_KEY in your local shell environment.
2. Add an approved validation task:
   node server/runner/enqueue.js repo.unit-tests "Run complete unit test suite"
3. Start one cycle:
   node server/runner/worker.js --once
4. Or keep polling:
   node server/runner/worker.js
5. Inspect .titan-runner/state.health.json for status. Queue contents and results remain encrypted in .titan-runner/state.enc.

The queue writer is intended to be run while the worker is stopped; this initial version does not yet provide a network queue API or distributed locking. Do not run multiple workers against the same state file.

## Important boundaries
- This is an operational local worker, not a hosted always-on service. It stops when the host stops.
- Current handlers perform repository validation only. They do not autonomously edit code, call external AI providers, or implement roadmap tasks.
- No persistent Render worker, database, or Key Value store is provisioned. No paid infrastructure, secrets, production environment, main-branch merge, or deployment is changed.
- The runner must be hosted on an always-on machine/service to continue unattended; that hosting step needs a separately approved zero-cost option or explicit budget approval.

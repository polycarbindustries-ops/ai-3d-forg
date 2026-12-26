# TITAN BRAIN V50 — Task 15: Durable Job Queue & Worker Architecture

Date: 2026-12-26
Status: Draft implementation; first CI run passed; a follow-up CI run is required for the final post-CI refinements.

## Branch and baseline
- Repository: polycarbindustries-ops/ai-3d-forg
- Draft branch: titan-v50/task-15-durable-job-queue
- Base: titan-v50/task-14-distributed-execution
- No main-branch writes, merge, deployment, paid resource, database provisioning, or production secret changes.

## Implementation
- Added server/jobs/postgresJobQueue.js with PostgreSQL-backed enqueue, idempotency keys, atomic worker claim using FOR UPDATE SKIP LOCKED, worker lease/heartbeat, cancellation, completion, bounded exponential retry, expired lease recovery, and status reads.
- Added explicit createJobWorker().runOnce(); it claims and handles at most one job. No automatic polling loop or background worker starts.
- Queue claim locks the singleton titan_emergency_state row and refuses work while Emergency Stop is active.
- Worker handlers receive an AbortSignal; a short configurable monitor renews the lease and checks cancellation. Queue/database errors abort the local signal. Handlers must cooperate with AbortSignal.
- Added migration 004_titan_jobs.sql with constrained states, bounded attempts, idempotency uniqueness and claim/lease indexes.
- Added deterministic fake-pool tests and an isolated GitHub Actions workflow.

## Job lifecycle
queued -> running -> succeeded
queued -> running -> retry_wait -> running (bounded attempts)
queued/retry_wait -> cancelled
running -> cancelled (cooperative handler stop)
running -> failed after final failed attempt or expired final lease

## Limits / production gates
- No real PostgreSQL instance was provisioned and migration 004 was not applied.
- Tests use a deterministic fake pool, not a live PostgreSQL concurrency test. Validate SKIP LOCKED behavior, transaction isolation, unique idempotency races, lease expiry and Emergency Stop ordering against a real disposable PostgreSQL database before production.
- This implementation is a queue primitive and one-shot worker runner, not an always-on worker service. It must be launched by a separately authorized runtime/worker deployment decision.
- Worker handlers must honor AbortSignal. JavaScript cannot forcibly stop arbitrary work; a handler that ignores cancellation can continue after lease loss.
- Retry delay is exponential and capped at five minutes; maximum attempts is capped at ten. Result and payload size are bounded.
- Job cancellation requested during a running handler is observed by the worker monitor; the handler must honor the signal. A handler result is rejected if cancellation has been requested.
- Emergency Stop blocks new claims. While a handler is running, its worker monitor polls the persistent Emergency Stop latch and job cancellation state; on activation it aborts the handler signal, records cancellation and stops retrying that job. This is cooperative polling, not a cross-table atomic transaction; handlers must honor AbortSignal.
- No Render settings, database credentials, external secrets, production workers, deployment, or main merge changed.

## Verification
- CI workflow is expected to run npm install, npm test and npm run build on this branch.
- Record final workflow run ID, test counts and build result here after observing the run.

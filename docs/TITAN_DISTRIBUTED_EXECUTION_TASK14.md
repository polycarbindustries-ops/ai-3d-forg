# TITAN BRAIN V50 — Task 14: Distributed Execution Control

Date: 2026-12-26

## Draft branch implementation
- Added `server/security/postgresExecutionCoordinator.js` using PostgreSQL transactions.
- Added migration `server/security/migrations/003_titan_execution_leases.sql`.
- Wired the coordinator into `server/server.js`, `routeSecurity.js`, and the control plane.
- Execution admission takes a row lock on the singleton Emergency Stop state, rechecks the exact permission grant in the same transaction, and inserts a durable execution lease before returning an execution ID.
- Emergency Stop takes the same row lock, updates the durable latch and marks all active leases `cancel_requested` in one transaction. Admission and Stop serialize on the same database row.
- Each active process polls its lease and updates its heartbeat. A remote cancellation request aborts its local `AbortController`; a coordination/database error also aborts local work (fail-closed).
- Reset refuses while active leases remain. Stale leases are marked failed after the configured lease timeout (default 30 seconds), so crashed processes do not block reset forever.
- Added deterministic fake-pool tests for cross-instance cancellation, grant recheck, DB failure rollback, stale lease recovery and reset behavior.

## Atomicity model
The `titan_emergency_state` singleton row is the serialization point. Both admission and stop use `SELECT ... FOR UPDATE` inside transactions. Admission rechecks the grant and inserts its lease before commit. Stop sets the latch and marks active leases for cancellation before commit. An admission committed before Stop is treated as active and receives a cancellation request; an admission ordered after Stop is rejected.

## Cooperative cancellation limits
- Cancellation is cooperative, not a way to forcibly terminate arbitrary provider work. The local process polls the database every 1.5 seconds and aborts its local signal; providers must honor AbortSignal for prompt cancellation.
- Other instances need database connectivity to observe the request. If the database is unavailable, new admissions fail and active local work aborts when its next heartbeat fails, but no remote process can receive a fresh DB cancellation update during the outage.
- A lease timeout can reclaim a process that stopped heartbeating. The default is 30 seconds; production tuning must account for expected scheduling pauses and network latency.
- Polling each active request every 1.5 seconds adds database load. Before large-scale use, replace per-request polling with a shared worker poller or PostgreSQL notification mechanism backed by periodic reconciliation.
- Multi-instance behavior is unit-tested with a deterministic fake pool, not a real multi-node PostgreSQL integration test.

## Production enablement (not performed)
1. Apply migrations 001, 002 and 003 to an approved PostgreSQL database.
2. Set `TITAN_DATABASE_URL` in the hosting platform's secret manager.
3. Set `TITAN_REQUIRE_DURABLE_REVOCATION=true`, `TITAN_REQUIRE_DURABLE_GOVERNANCE=true`, and `TITAN_REQUIRE_DISTRIBUTED_EXECUTION=true` only after database and schema verification.
4. Validate two independent backend instances, admission-vs-stop races, remote cancellation polling, stale lease recovery, and reset behavior before rollout.

No database was provisioned, no migration was executed, no Render configuration or production secret was changed, and no deployment or main-branch merge occurred.

## CI verification
- Successful GitHub Actions run: `51926659983`.
- `npm install`: passed; `npm test`: 65/65 passed, 0 failed; `npm run build`: passed.
- One earlier test run exposed a fake-clock mismatch in the lease-expiry test; the test clock was made deterministic and the final workflow passed.
- Final branch head: `75cca3f344fd8d846c8694136f860c8f15251ef5`.
- Compared with `main`: ahead 103 commits, behind 0. Main was not modified.

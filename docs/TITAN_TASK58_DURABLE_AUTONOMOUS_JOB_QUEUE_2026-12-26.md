# TITAN Task 58 — Durable Autonomous Job Queue

Date: 2026-12-26
Branch: titan-v50/task-58-durable-autonomous-job-queue
Base: titan-v50/task-56-autonomous-runner-and-research-history

## Implemented
- PostgreSQL job table and indexes in migration 011.
- Idempotent enqueue scoped to a SHA-256 owner partition.
- Atomic single-job claim using row locking and SKIP LOCKED.
- Bounded worker lease, heartbeat, completion and failure transitions.
- Expired running leases can be reclaimed by a later claim.
- Maximum three attempts, bounded payload/TTL/lease/priority, short error codes.
- Protected operations (production deploy, main merge, destructive production data, credentials, permissions, paid spend and production config) are rejected at enqueue.
- No secrets are accepted as a queue credential or fetched by the queue module.

## Safety and limitations
- This is a persistence/queue foundation, not a continuously running worker process or scheduler.
- Migration 011 is not applied to any database; no production DB or service was changed.
- No task handler executes automatically. A future worker service must re-check the runner policy, Emergency Stop, owner authorization, budgets and draft-branch constraints before every action.
- Lease recovery is at-least-once: task handlers must be idempotent; exactly-once external side effects are not promised.
- The database must be configured and available for durability and multi-worker coordination.
- No paid resources, external connectors, deployment or merge were activated.

## Validation
- Unit tests cover enqueue validation, idempotency SQL, protected-action rejection, atomic claims, leases, heartbeats and retry transition.
- GitHub Actions result to be recorded after CI completes.

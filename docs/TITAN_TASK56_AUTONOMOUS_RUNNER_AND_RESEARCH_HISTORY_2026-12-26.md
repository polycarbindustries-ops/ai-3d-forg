# TITAN Task 56 — Bounded Autonomous Runner & Durable Research History

Date: 2026-12-26
Branch: titan-v50/task-56-autonomous-runner-and-research-history
Base: titan-v50/task-55-market-intelligence-integration
Base commit verified: a98b0051c6d40db414926bc58eec408c525adfb9

## Delivered
- `server/security/autonomousRunnerPolicy.js`: bounded one-hour maximum session policy, task/retry/concurrency caps, explicit task state transitions, deadline and Emergency Stop gates, and protected-action deny rules.
- `server/security/postgresMarketResearchStore.js`: hashed owner-key partitioning, atomic per-owner fixed-window quota consumption, durable report history, owner-scoped pagination and expiry cleanup.
- `server/security/migrations/010_titan_market_research.sql`: history and quota tables with checks and indexes.
- Unit tests and dedicated CI workflow.

## Safety and architecture
- Default runner policy is draft-only, one concurrent task, up to 3 attempts, one-hour maximum, zero paid-spend allowance, no secrets access, no merge/deploy authority.
- Production deployment, main merge, destructive production data, credential/permission changes, paid spend and production config are denied by policy and require separate owner authorization.
- Emergency Stop is a mandatory start gate.
- Owner IDs are salted/secret-hashed before database partitioning; raw owner IDs are not stored by this module.
- Research records have configurable 1–365 day retention (default 30 days); only the owner hash can list their records.
- Quota consumption uses a single atomic PostgreSQL upsert; when exhausted it fails closed.

## Important implementation boundary
- This task delivers the runner's policy/state foundation, NOT a continuously executing worker or scheduler. It does not run code, spawn subprocesses, persist a task queue, or wake itself. A later task must add a trusted scheduler/worker adapter, durable job queue, lease recovery, heartbeat, cancellation propagation and operational deployment plan.
- Research persistence/quota store is not yet wired into the live `/api/market-intelligence/search` route. The route currently remains protected by existing owner/capability/execution controls, but history/quota are not active until a later integration task.
- Migration 010 is not applied to any database. No production DB/config changes were made.
- No production deployment, merge, credentials, paid spend or external service changes.

## Validation
- Unit tests added for policy, bounded sessions, stop gates, transitions, owner hashing, atomic quota behavior, owner scoping and retention validation.
- CI result to be recorded after GitHub Actions completes.

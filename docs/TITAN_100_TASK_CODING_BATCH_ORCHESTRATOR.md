# TITAN dependency-aware coding batch orchestrator

## Contract
- Accepts 1–100 coding tasks, concurrency 1–10 and at most 3 attempts per task.
- Builds a deterministic SHA-256 plan with the existing batch planner before invoking the runtime.
- Runs tasks in dependency waves; each wave is capped by the requested concurrency.
- A dependency is considered satisfied only when its task reports `TESTS_PASSED_REVIEW_REQUIRED` and a passing test result.
- Failed, blocked, or dependency-blocked prerequisites prevent downstream execution. Dependency blocks propagate transitively.
- Missing dependencies, duplicate edges and cycles are rejected before any runtime call.
- Results are returned in the caller's original input order and include wave, dependencies, plan hash and explicit review status.
- Progress callback failures and workspace cleanup failures are captured without silently changing task outcomes.
- Passing tasks remain `REVIEW_REQUIRED`; no commit, merge, deployment or external action occurs.

## Twenty verified capabilities
1. Plan creation before execution.
2. Deterministic plan fingerprint in results.
3. Dependency-wave execution.
4. Prerequisite success gating.
5. Direct dependency blocking.
6. Transitive dependency blocking.
7. Independent task parallelism.
8. Concurrency-bounded waves.
9. Original input-order result serialization.
10. Missing dependency preflight rejection.
11. Cycle preflight rejection.
12. Duplicate dependency edge rejection.
13. Bounded retry for failed tests.
14. Bounded retry for thrown runtime errors.
15. No retry for tests-not-run results.
16. Superseded workspace cleanup.
17. Final failed workspace retention for review.
18. Cleanup failure reporting.
19. Progress callback error isolation and dependency-blocked notifications.
20. Summary accounting and explicit no-commit/no-merge/no-deploy guarantees.

## Use
Import `executeCodingBatch` and pass task records with unique positive IDs, non-empty titles, exact 40-character base commit SHAs and optional `dependsOn` arrays. Supply a trusted runtime created with a reviewed model adapter and sandbox test runner.

## Limitations and runner activation
This is an execution orchestrator library, not a persistent worker. It does not start itself, survive process restarts, provision a host or Docker daemon, connect an AI provider, create credentials, or run without an operator-managed process. The current repository work does not activate a live worker. Activation requires an explicitly provisioned persistent host, operator-configured trusted provider adapter, reviewed digest-pinned sandbox image, secret management, health monitoring and a controlled pilot. Paid resources, production changes and deployment are not included.

# TITAN 10-task batch planner

This module adds deterministic planning for batches of up to 100 coding tasks.

## Ten completed planner capabilities
1. Validates batch size (1–100).
2. Caps requested concurrency (1–10).
3. Validates unique positive task IDs.
4. Validates bounded titles and exact base commit SHAs.
5. Validates dependency list shape and rejects duplicates/self-dependencies.
6. Rejects missing dependencies instead of assuming they passed.
7. Detects dependency cycles.
8. Produces deterministic, concurrency-bounded execution waves.
9. Produces a stable SHA-256 plan fingerprint.
10. Deep-freezes the plan to prevent accidental mutation after validation.

## Safety
The planner does not execute code, call an AI provider, access credentials, commit, merge or deploy. A plan is not an execution record. Every task still requires the separately configured trusted coding runtime and reviewed sandbox.

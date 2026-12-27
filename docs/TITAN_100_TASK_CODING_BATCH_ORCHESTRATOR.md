# TITAN 100-task coding batch orchestrator

## Contract
- Accepts 1–100 independently specified coding tasks.
- Executes with concurrency 1–10 (default 10).
- Maximum 3 attempts per task (default 3).
- Requires a trusted, injected coding runtime. No model provider is selected or called by this module.
- A task is counted as `REVIEW_REQUIRED` only when the injected runtime reports passing tests. This is not merge approval.
- A task with tests `NOT_RUN` is `BLOCKED`, not passed.
- Failed attempts are disposed before retry; the final failed workspace is retained for diagnosis.
- Every result explicitly reports committed/merged/deployed as false.

## Use
Import `executeCodingBatch` and pass task records with unique positive IDs, non-empty titles and exact 40-character base commit SHAs, plus a runtime created with a trusted model adapter and a reviewed sandbox test runner.

## Limitations
This is an orchestration library, not a persistent worker or AI provider. It does not enqueue work across restarts, provision Docker, supply API credentials, commit code, merge pull requests, or deploy. It must be hosted by a separately provisioned operator-controlled process.

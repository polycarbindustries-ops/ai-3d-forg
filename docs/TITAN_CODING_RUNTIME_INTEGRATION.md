# TITAN V50 — Coding Runtime Integration

## What is integrated
- Composes the Git-blob isolated workspace snapshotter with the structured AI file-proposal executor.
- Each task gets a disposable snapshot of an exact base commit.
- Model output is validated and written only inside that task workspace.
- Invalid proposals cause workspace cleanup and no partial task result.
- Successful output is returned as `REVIEW_REQUIRED`, with an explicit evidence record.
- Explicit disposal removes the task workspace.

## Hard boundaries
- The model adapter is injected by trusted host code; no provider is connected by default.
- Generated code is not executed. Tests are not run by this runtime.
- No branch creation, commit, merge, deployment, production write, or external action occurs.
- The workspace is filesystem separation, not an OS sandbox. Do not run generated code until an OS/container sandbox with CPU/memory/process limits and network disabled is integrated.
- Results remain pending human review; a future reviewer must run focused tests and full repository regression before accepting changes.

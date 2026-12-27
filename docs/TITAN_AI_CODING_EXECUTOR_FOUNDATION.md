# TITAN V50 — AI Coding Executor Foundation

## Added in this change
- Provider-neutral coding executor that accepts a trusted model adapter function from the host.
- Structured file proposal contract with path allowlists, file-count and byte limits, duplicate-path rejection, protected-file rejection, and traversal checks.
- Preflight validation of every target before writes; symbolic-link paths are rejected.
- Writes are staged and rolled back on a commit failure.
- Tests cover safe writes, traversal, protected files, duplicates, size limits, no-partial-write on invalid proposals, and symlink refusal.

## Validation status
- CI is required on the latest PR head before this foundation can be considered accepted.

## Not enabled yet
- No model provider is connected or called by default. No API key, paid service, or external network call is used by this module.
- This executor is not registered as a queue handler yet. It must be integrated only after a disposable isolated checkout/workspace, sandbox limits, review gates, and post-change validation are available.
- The workspace must be a disposable branch checkout, not a production directory. This module does not itself create Git branches or provide OS-level sandboxing.
- No autonomous 100-task execution is started by this commit.

## Host integration contract
A trusted host may construct `createAiTaskExecutor({ modelAdapter, workspaceRoot })`. The adapter receives the task and explicit constraints, and returns `{ summary, files: [{ path, content }] }`. The executor never accepts shell commands, arbitrary executable payloads, credentials, or external-action instructions from the model output.

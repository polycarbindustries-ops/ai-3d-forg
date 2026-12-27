# TITAN V50 — Isolated Coding Workspace Foundation

## Implementation
- Creates a disposable task workspace from an exact 40-character Git commit.
- Reads Git tree metadata and blob objects directly; it does not run checkout, repository hooks, smudge filters, submodules, or symlink targets.
- Rejects symlinks, submodules, unsupported tree entries, unsafe paths, protected directories, invalid IDs, existing destinations, and oversized snapshots.
- Uses fixed Git argument arrays with `shell: false`; repository files are copied as data, never executed.
- Workspace parent must be a real directory outside the source repository.
- Provides explicit cleanup for a task workspace.

## Security boundary
This is a filesystem isolation and source-snapshot primitive, not an OS sandbox. It does not constrain CPU, memory, syscalls, or network access for tests or generated code. Never run generated code in the host process or production environment. A separate OS/container sandbox with resource limits and network disabled is required before execution.

## Not enabled
- Not connected to the AI provider adapter or queue handler.
- No provider credentials, paid calls, external APIs, or production writes.
- Does not create branches, commit, merge, or deploy.

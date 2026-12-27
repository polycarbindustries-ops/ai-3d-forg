import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createIsolatedWorkspace, removeIsolatedWorkspace } from "../../server/runner/isolatedWorkspace.js";

async function makeRepo(parent) {
  const repo = join(parent, "source");
  await mkdir(repo);
  execFileSync("git", ["init", "-q", repo]);
  execFileSync("git", ["-C", repo, "config", "user.email", "test@example.invalid"]);
  execFileSync("git", ["-C", repo, "config", "user.name", "TITAN Tests"]);
  await mkdir(join(repo, "server"));
  await writeFile(join(repo, "server", "sample.js"), "export const answer = 42;\n");
  execFileSync("git", ["-C", repo, "add", "server/sample.js"]);
  execFileSync("git", ["-C", repo, "commit", "-qm", "fixture"]);
  const sha = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return { repo, sha };
}

test("creates a disposable source snapshot without running checkout hooks", async t => {
  const parent = await mkdtemp(join(tmpdir(), "titan-workspaces-"));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const { repo, sha } = await makeRepo(parent);
  const workspaceParent = join(parent, "workspaces");
  await mkdir(workspaceParent);
  const result = await createIsolatedWorkspace({ repositoryRoot: repo, workspaceParent, taskId: "task-1", baseCommit: sha });
  assert.equal(result.files, 1);
  assert.equal(result.hooksExecuted, false);
  assert.equal(await readFile(join(result.workspacePath, "server/sample.js"), "utf8"), "export const answer = 42;\n");
  await removeIsolatedWorkspace({ workspaceParent, workspacePath: result.workspacePath });
  await assert.rejects(() => readFile(join(result.workspacePath, "server/sample.js"), "utf8"), { code: "ENOENT" });
});

test("rejects symlinks and submodules in source trees", async t => {
  const parent = await mkdtemp(join(tmpdir(), "titan-workspaces-bad-"));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const { repo, sha } = await makeRepo(parent);
  const outside = join(parent, "outside.txt");
  await writeFile(outside, "outside");
  await symlink(outside, join(repo, "server", "linked.txt"));
  execFileSync("git", ["-C", repo, "add", "server/linked.txt"]);
  execFileSync("git", ["-C", repo, "commit", "-qm", "symlink"]);
  const unsafeSha = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const workspaceParent = join(parent, "workspaces");
  await mkdir(workspaceParent);
  await assert.rejects(() => createIsolatedWorkspace({ repositoryRoot: repo, workspaceParent, taskId: "unsafe", baseCommit: unsafeSha }), /symlink|unsupported Git entry/i);
});

test("rejects invalid commits, existing destinations, and workspace parents inside source", async t => {
  const parent = await mkdtemp(join(tmpdir(), "titan-workspaces-args-"));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const { repo, sha } = await makeRepo(parent);
  const workspaceParent = join(parent, "workspaces");
  await mkdir(workspaceParent);
  await assert.rejects(() => createIsolatedWorkspace({ repositoryRoot: repo, workspaceParent: repo, taskId: "inside", baseCommit: sha }), /outside/);
  await assert.rejects(() => createIsolatedWorkspace({ repositoryRoot: repo, workspaceParent, taskId: "bad", baseCommit: "HEAD" }), /full 40-character/);
  await mkdir(join(workspaceParent, "task-existing"));
  await assert.rejects(() => createIsolatedWorkspace({ repositoryRoot: repo, workspaceParent, taskId: "existing", baseCommit: sha }), /already exists/);
});

test("enforces snapshot file and total byte limits", async t => {
  const parent = await mkdtemp(join(tmpdir(), "titan-workspaces-limits-"));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const { repo, sha } = await makeRepo(parent);
  const workspaceParent = join(parent, "workspaces");
  await mkdir(workspaceParent);
  await assert.rejects(() => createIsolatedWorkspace({ repositoryRoot: repo, workspaceParent, taskId: "small", baseCommit: sha, maxFileBytes: 5, maxTotalBytes: 5 }), /per-file size limit/);
});

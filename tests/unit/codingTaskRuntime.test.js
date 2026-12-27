import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createCodingTaskRuntime } from "../../server/runner/codingTaskRuntime.js";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "titan-coding-runtime-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repo = join(root, "repo");
  const workspaceParent = join(root, "workspaces");
  await mkdir(repo);
  await mkdir(workspaceParent);
  execFileSync("git", ["init", "-q", repo]);
  execFileSync("git", ["-C", repo, "config", "user.email", "test@example.invalid"]);
  execFileSync("git", ["-C", repo, "config", "user.name", "TITAN Tests"]);
  await mkdir(join(repo, "server"));
  await writeFile(join(repo, "server/original.js"), "export const original = true;\n");
  execFileSync("git", ["-C", repo, "add", "server/original.js"]);
  execFileSync("git", ["-C", repo, "commit", "-qm", "fixture"]);
  const baseCommit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return { root, repo, workspaceParent, baseCommit };
}

test("runtime creates a task workspace, applies a model proposal and leaves review pending", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  let calls = 0;
  const runtime = createCodingTaskRuntime({
    repositoryRoot: repo,
    workspaceParent,
    modelAdapter: async ({ task, constraints }) => {
      calls += 1;
      assert.equal(task.id, 11);
      assert.equal(constraints.noShellCommands, true);
      return { summary: "Add a generated source file", files: [{ path: "server/generated.js", content: "export const generated = true;\n" }] };
    }
  });
  const result = await runtime.execute({ id: 11, title: "Add generated source", baseCommit });
  assert.equal(calls, 1);
  assert.equal(result.status, "REVIEW_REQUIRED");
  assert.equal(result.execution.generatedCodeExecuted, false);
  assert.equal(result.execution.testsExecuted, false);
  assert.equal(await readFile(join(result.workspacePath, "server/generated.js"), "utf8"), "export const generated = true;\n");
  await assert.rejects(() => readFile(join(repo, "server/generated.js"), "utf8"), { code: "ENOENT" });
  await runtime.dispose(result);
  assert.deepEqual(await readdir(workspaceParent), []);
});

test("runtime cleans up its workspace when model output is rejected", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  const runtime = createCodingTaskRuntime({
    repositoryRoot: repo,
    workspaceParent,
    modelAdapter: async () => ({ summary: "Unsafe proposal", files: [{ path: "../escape.js", content: "bad" }] })
  });
  await assert.rejects(() => runtime.execute({ id: 12, title: "Unsafe", baseCommit }), /traversal|approved workspace roots/);
  assert.deepEqual(await readdir(workspaceParent), []);
});

test("runtime rejects invalid task identifiers before invoking the model", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  let calls = 0;
  const runtime = createCodingTaskRuntime({
    repositoryRoot: repo,
    workspaceParent,
    modelAdapter: async () => { calls += 1; return { summary: "x", files: [{ path: "server/x.js", content: "x" }] }; }
  });
  await assert.rejects(() => runtime.execute({ id: -1, title: "Bad id", baseCommit }), /positive integer/);
  assert.equal(calls, 0);
  assert.deepEqual(await readdir(workspaceParent), []);
});

test("runtime refuses disposal of a forged or mismatched workspace result", async t => {
  const { repo, workspaceParent } = await fixture(t);
  const runtime = createCodingTaskRuntime({ repositoryRoot: repo, workspaceParent, modelAdapter: async () => ({}) });
  await assert.rejects(() => runtime.dispose({ status: "REVIEW_REQUIRED", taskId: 5, workspacePath: "/tmp/not-the-task" }), /does not match/);
});

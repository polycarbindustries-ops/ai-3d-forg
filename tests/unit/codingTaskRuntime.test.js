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
  await writeFile(join(repo, "server/original.js"), "export const original = true;\\n");
  execFileSync("git", ["-C", repo, "add", "server/original.js"]);
  execFileSync("git", ["-C", repo, "commit", "-qm", "fixture"]);
  const baseCommit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return { root, repo, workspaceParent, baseCommit };
}

function proposalAdapter() {
  return async ({ task, constraints }) => {
    assert.equal(task.id, 11);
    assert.equal(constraints.noShellCommands, true);
    return { summary: "Add a generated source file", files: [{ path: "server/generated.js", content: "export const generated = true;\\n" }] };
  };
}

test("runtime applies proposal only in task workspace and truthfully reports tests not run", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  const runtime = createCodingTaskRuntime({ repositoryRoot: repo, workspaceParent, modelAdapter: proposalAdapter() });
  const result = await runtime.execute({ id: 11, title: "Add generated source", baseCommit });
  assert.equal(result.status, "TESTS_NOT_RUN_REVIEW_REQUIRED");
  assert.equal(result.execution.generatedCodeExecuted, false);
  assert.equal(result.execution.testsExecuted, false);
  assert.equal(result.tests.status, "NOT_RUN");
  assert.equal(await readFile(join(result.workspacePath, "server/generated.js"), "utf8"), "export const generated = true;\\n");
  await assert.rejects(() => readFile(join(repo, "server/generated.js"), "utf8"), { code: "ENOENT" });
  await runtime.dispose(result);
  assert.deepEqual(await readdir(workspaceParent), []);
});

test("runtime invokes injected sandbox runner and records a passing result", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  let invoked = false;
  const runtime = createCodingTaskRuntime({
    repositoryRoot: repo, workspaceParent, modelAdapter: proposalAdapter(),
    testRunner: async ({ workspacePath }) => {
      invoked = true;
      assert.match(await readFile(join(workspacePath, "server/generated.js"), "utf8"), /generated/);
      return { passed: true, status: "PASSED", exitCode: 0, stdout: "tests ok", stderr: "", sandbox: "mock-isolated-runner" };
    }
  });
  const result = await runtime.execute({ id: 11, title: "Add generated source", baseCommit });
  assert.equal(invoked, true);
  assert.equal(result.status, "TESTS_PASSED_REVIEW_REQUIRED");
  assert.equal(result.execution.testsExecuted, true);
  assert.equal(result.execution.committed, false);
  assert.equal(result.tests.exitCode, 0);
  await runtime.dispose(result);
});

test("failed sandbox tests preserve the workspace for human review", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  const runtime = createCodingTaskRuntime({
    repositoryRoot: repo, workspaceParent, modelAdapter: proposalAdapter(),
    testRunner: async () => ({ passed: false, status: "FAILED", exitCode: 1, stderr: "assertion failed" })
  });
  const result = await runtime.execute({ id: 11, title: "Add generated source", baseCommit });
  assert.equal(result.status, "TESTS_FAILED_REVIEW_REQUIRED");
  assert.equal(result.execution.testsExecuted, true);
  assert.equal(await readFile(join(result.workspacePath, "server/generated.js"), "utf8").then(() => true), true);
  await runtime.dispose(result);
});

test("sandbox runner exceptions become blocked review results and preserve workspace", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  const runtime = createCodingTaskRuntime({
    repositoryRoot: repo, workspaceParent, modelAdapter: proposalAdapter(),
    testRunner: async () => { throw new Error("Docker daemon unavailable"); }
  });
  const result = await runtime.execute({ id: 11, title: "Add generated source", baseCommit });
  assert.equal(result.status, "TESTS_BLOCKED_REVIEW_REQUIRED");
  assert.equal(result.tests.status, "BLOCKED");
  assert.match(result.tests.stderr, /Docker daemon unavailable/);
  await runtime.dispose(result);
});

test("runtime rejects invalid task identifiers before invoking the model", async t => {
  const { repo, workspaceParent, baseCommit } = await fixture(t);
  let calls = 0;
  const runtime = createCodingTaskRuntime({
    repositoryRoot: repo, workspaceParent,
    modelAdapter: async () => { calls += 1; return { summary: "x", files: [{ path: "server/x.js", content: "x" }] }; }
  });
  await assert.rejects(() => runtime.execute({ id: -1, title: "Bad id", baseCommit }), /positive integer/);
  assert.equal(calls, 0);
  assert.deepEqual(await readdir(workspaceParent), []);
});

test("runtime refuses disposal of a forged or mismatched workspace result", async t => {
  const { repo, workspaceParent } = await fixture(t);
  const runtime = createCodingTaskRuntime({ repositoryRoot: repo, workspaceParent, modelAdapter: proposalAdapter() });
  await assert.rejects(() => runtime.dispose({ status: "TESTS_PASSED_REVIEW_REQUIRED", taskId: 5, workspacePath: "/tmp/not-the-task" }), /does not match/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildSandboxArgs, createDockerSandboxRunner } from "../../server/runner/dockerSandbox.js";

const image = "registry.example.invalid/titan/node-runner@sha256:" + "a".repeat(64);

test("builds fixed Docker arguments with isolation controls", () => {
  const args = buildSandboxArgs({ image, workspacePath: "/tmp/titan-task" });
  assert.ok(args.includes("--network=none"));
  assert.ok(args.includes("--read-only"));
  assert.ok(args.includes("--cap-drop=ALL"));
  assert.ok(args.includes("--security-opt=no-new-privileges:true"));
  assert.ok(args.includes("--pull=never"));
  assert.equal(args.at(-2), "node");
  assert.equal(args.at(-1), "--test");
  assert.equal(args.includes("sh"), false);
});

test("rejects mutable image tags and unpinned image names", () => {
  for (const value of ["node:22", "node:latest", "registry.example.invalid/node@sha256:abc"]) {
    assert.throws(() => buildSandboxArgs({ image: value, workspacePath: "/tmp/task" }), /pinned by sha256/);
  }
});

test("rejects mount delimiter paths and out-of-range resource limits", () => {
  assert.throws(() => buildSandboxArgs({ image, workspacePath: "/tmp/a,b" }), /Docker mount delimiters/);
  assert.throws(() => buildSandboxArgs({ image, workspacePath: "/tmp/task", memoryMb: 64 }), /memory limit/);
  assert.throws(() => buildSandboxArgs({ image, workspacePath: "/tmp/task", cpuCount: 99 }), /CPU limit/);
  assert.throws(() => buildSandboxArgs({ image, workspacePath: "/tmp/task", timeoutMs: 9999999 }), /execution timeout/);
});

test("invokes only fixed docker command without shell or caller environment", async t => {
  const workspacePath = await mkdtemp(join(tmpdir(), "titan-docker-sandbox-"));
  t.after(() => rm(workspacePath, { recursive: true, force: true }));
  let captured;
  const run = createDockerSandboxRunner({
    image,
    spawnSync: (...args) => {
      captured = args;
      return { status: 0, stdout: "tests passed", stderr: "" };
    }
  });
  const result = await run({ workspacePath });
  assert.equal(result.status, "PASSED");
  assert.equal(captured[0], "docker");
  assert.equal(captured[2].shell, false);
  assert.ok(captured[1].includes("--network=none"));
  assert.equal(captured[1].at(-1), "--test");
  assert.equal(captured[2].env.API_KEY, undefined);
});

test("maps timeout and nonzero exits to explicit failure states", async t => {
  const workspacePath = await mkdtemp(join(tmpdir(), "titan-docker-fail-"));
  t.after(() => rm(workspacePath, { recursive: true, force: true }));
  const timeout = createDockerSandboxRunner({ image, spawnSync: () => ({ error: Object.assign(new Error("timed out"), { code: "ETIMEDOUT" }) }) });
  assert.equal((await timeout({ workspacePath })).status, "TIMEOUT");
  const failed = createDockerSandboxRunner({ image, spawnSync: () => ({ status: 17, stdout: "", stderr: "test failure" }) });
  const result = await failed({ workspacePath });
  assert.equal(result.status, "FAILED");
  assert.equal(result.exitCode, 17);
});

test("rejects symbolic-link workspaces before invoking Docker", async t => {
  const parent = await mkdtemp(join(tmpdir(), "titan-docker-link-"));
  const actual = join(parent, "actual");
  const alias = join(parent, "alias");
  await mkdir(actual);
  await symlink(actual, alias);
  t.after(() => rm(parent, { recursive: true, force: true }));
  let called = false;
  const run = createDockerSandboxRunner({ image, spawnSync: () => { called = true; return { status: 0 }; } });
  await assert.rejects(() => run({ workspacePath: alias }), /real directory/);
  assert.equal(called, false);
});

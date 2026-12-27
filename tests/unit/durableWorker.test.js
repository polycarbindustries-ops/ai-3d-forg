import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEncryptedState } from "../../server/runner/secureTaskRunner.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const enqueueScript = join(root, "server/runner/enqueue.js");
const workerScript = join(root, "server/runner/worker.js");

test("worker consumes an encrypted queue and records a real successful build", async t => {
  const directory = await mkdtemp(join(tmpdir(), "titan-runner-"));
  t.after(async () => rm(directory, { recursive: true, force: true }));
  const key = randomBytes(32).toString("hex");
  const statePath = join(directory, "queue.enc");
  const env = { ...process.env, TITAN_RUNNER_KEY: key, TITAN_RUNNER_STATE: statePath };

  execFileSync(process.execPath, [enqueueScript, "repo.build", "Run Vite production build"], { cwd: root, env, stdio: "pipe", timeout: 15000 });
  execFileSync(process.execPath, [workerScript, "--once"], { cwd: root, env, stdio: "pipe", timeout: 15 * 60 * 1000 });

  const state = await loadEncryptedState(statePath, key);
  assert.equal(state.tasks.length, 1);
  assert.equal(state.tasks[0].status, "PASSED", JSON.stringify(state.tasks[0].evidence ?? { error: state.tasks[0].error }));
  assert.equal(state.tasks[0].evidence.exitCode, 0);

  const health = JSON.parse(await readFile(statePath.replace(/\.enc$/, ".health.json"), "utf8"));
  assert.equal(health.status, "stopped");
  assert.equal(health.total, 1);
  assert.equal(health.passed, 1);
  assert.equal(health.failed, 0);
});

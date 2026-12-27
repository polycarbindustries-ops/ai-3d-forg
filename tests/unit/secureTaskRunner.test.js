import test from "node:test";
import assert from "node:assert/strict";
import { encryptState, decryptState, runBatch, saveEncryptedState } from "../../server/runner/secureTaskRunner.js";
import { mkdtemp, readdir, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

const KEY = "11".repeat(32);

test("AES-256-GCM state round trips and detects tampering", () => {
  const state = { tasks: [{ id: 1, status: "PASSED" }] };
  const encrypted = encryptState(state, KEY);
  assert.deepEqual(decryptState(encrypted, KEY), state);
  const envelope = JSON.parse(encrypted);
  envelope.data = Buffer.from("tampered").toString("base64");
  assert.throws(() => decryptState(JSON.stringify(envelope), KEY));
});

test("runner executes registered handlers with bounded concurrency", async () => {
  let active = 0, peak = 0;
  const tasks = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, handler: "ok" }));
  const result = await runBatch({ tasks, concurrency: 99, handlers: { ok: async () => {
    active++; peak = Math.max(peak, active); await new Promise(r => setTimeout(r, 4)); active--;
    return { passed: true, summary: "unit test passed" };
  } } });
  assert.equal(result.summary.passed, 12);
  assert.ok(peak <= 10);
  assert.equal(result.summary.concurrencyLimit, 10);
  assert.equal(result.summary.peakConcurrency, peak);
});

test("dependent tasks wait for prerequisites instead of being prematurely blocked", async () => {
  const order = [];
  const tasks = [
    { id: 2, handler: "record", dependsOn: [1] },
    { id: 1, handler: "record" },
    { id: 3, handler: "record", dependsOn: [2] }
  ];
  const result = await runBatch({ tasks, concurrency: 3, handlers: { record: async task => {
    order.push(task.id);
    return { passed: true };
  } } });
  assert.deepEqual(order, [1, 2, 3]);
  assert.equal(result.summary.passed, 3);
});

test("missing handlers are blocked, never falsely passed", async () => {
  const result = await runBatch({ tasks: [{ id: 1, handler: "not-approved" }], handlers: {} });
  assert.equal(result.tasks[0].status, "BLOCKED");
  assert.equal(result.summary.passed, 0);
});

test("failed handlers retry no more than three times", async () => {
  let attempts = 0;
  const result = await runBatch({ tasks: [{ id: 7, handler: "fail", maxAttempts: 99 }], retryBaseMs: 0, handlers: { fail: async () => { attempts++; throw new Error("expected"); } } });
  assert.equal(attempts, 3);
  assert.equal(result.tasks[0].status, "FAILED");
});

test("encrypted state save removes temporary files when final replacement fails", async t => {
  const directory = await mkdtemp(join(tmpdir(), "titan-state-write-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const targetDirectory = join(directory, "target-is-a-directory");
  await mkdir(targetDirectory);
  await assert.rejects(() => saveEncryptedState(targetDirectory, { tasks: [] }, KEY));
  const files = await readdir(directory);
  assert.deepEqual(files, ["target-is-a-directory"]);
});

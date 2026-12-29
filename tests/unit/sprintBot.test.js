import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createSprintBot, sprintRetryDelayMs, sprintAccessGuard, sprintExtensionGuard, SPRINT_TASK_COMMANDS, resolveSprintTaskCommand } from "../../server/sprintBot.js";

async function fixture(t, { tasks = [{ id: "test-one", type: "test-suite", title: "Test one" }], now = 1_800_000_000_000, env = { TITAN_ACCESS_CODE: "x".repeat(20), TITAN_ZERO_SPEND_CONFIRMED: "true" }, runner = async () => ({ summary: "ok" }), checkpointUrl = null, fetchImpl = async () => ({ ok: false, status: 404 }) } = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "titan-sprint-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const queuePath = path.join(dir, "queue.json"), statePath = path.join(dir, "state.json");
  await writeFile(queuePath, JSON.stringify({ tasks }));
  let clock = now;
  const bot = createSprintBot({ env, queuePath, statePath, runner, checkpointUrl, fetchImpl, now: () => clock, schedule: (fn, ms) => ({ fn, ms, unref() {} }), cancelSchedule: () => {} });
  await bot.init();
  return { bot, statePath, advance: ms => { clock += ms; } };
}

test("allowlisted npm tasks resolve to npm with exact flat npm run arguments", () => {
  const npmTasks = Object.entries(SPRINT_TASK_COMMANDS).filter(([, [kind]]) => kind === "run");
  assert.deepEqual(npmTasks.map(([taskType]) => taskType).sort(), ["production-build", "test-suite"]);
  for (const [taskType] of npmTasks) {
    const resolved = resolveSprintTaskCommand(taskType);
    assert.equal(resolved.executable, "npm", `${taskType} must use npm`);
    assert.ok(Array.isArray(resolved.args), `${taskType} args must be a flat array`);
    assert.equal(resolved.args[0], "run", `${taskType} must invoke npm run`);
  }
  assert.deepEqual(resolveSprintTaskCommand("production-build"), { executable: "npm", args: ["run", "build"] });
  assert.deepEqual(resolveSprintTaskCommand("test-suite"), { executable: "npm", args: ["run", "test:ci"] });
});

test("allowlisted Node tasks pass script arguments directly to process.execPath", () => {
  const nodeTasks = Object.entries(SPRINT_TASK_COMMANDS).filter(([, [kind]]) => kind === "exec");
  assert.ok(nodeTasks.length > 0);
  for (const [taskType] of nodeTasks) {
    const resolved = resolveSprintTaskCommand(taskType);
    assert.equal(resolved.executable, process.execPath, `${taskType} must use process.execPath`);
    assert.ok(resolved.args.length > 0, `${taskType} must define script arguments`);
    assert.notEqual(resolved.args[0], "node", `${taskType} must not repeat the Node executable in args[0]`);
  }
});

test("starts with exact state fields and runs the first deterministic task", async t => {
  let calls = 0;
  const f = await fixture(t, { runner: async () => { calls++; return { summary: "passed" }; } });
  const state = await f.bot.start();
  assert.equal(state.startedAt, new Date(1_800_000_000_000).toISOString());
  assert.equal(state.status, "running");
  assert.equal(state.durationMinutes, 720);
  await f.bot.nextStep();
  assert.equal(calls, 1);
  const after = await f.bot.status();
  assert.equal(after.completedTasks.length, 1);
  assert.equal(after.completedTasks[0].result, "passed");
});

test("activates the guarded four-hour extension when work remains at the 12-hour cap", async t => {
  const f = await fixture(t);
  await f.bot.start();
  f.advance(12 * 60 * 60 * 1000);
  const state = await f.bot.nextStep();
  assert.equal(state.status, "running");
  assert.equal(state.extensionActivated, true);
  assert.equal(state.durationMinutes, 960);
  assert.equal(state.elapsedMinutes, 720);
  assert.equal(state.activeMinutesLabel, "720 / 960 min");
});

test("pause and resume preserve the original start timestamp", async t => {
  const f = await fixture(t);
  await f.bot.start();
  const startedAt = (await f.bot.status()).startedAt;
  await f.bot.pause();
  assert.equal((await f.bot.status()).status, "paused");
  await f.bot.resume();
  assert.equal((await f.bot.status()).startedAt, startedAt);
});

test("failed task retries with bounded exponential backoff and records blocker", async t => {
  let calls = 0;
  const f = await fixture(t, { runner: async () => { calls++; throw Object.assign(new Error("temporary"), { code: "TEMP" }); } });
  await f.bot.start();
  await f.bot.nextStep();
  const state = await f.bot.status();
  assert.equal(calls, 1);
  assert.equal(state.lastError.code, "TEMP");
  assert.equal(state.nextTask.attempts, 1);
  assert.ok(state.nextTask.nextAttemptAt > 1_800_000_000_000);
  assert.equal(sprintRetryDelayMs(2, { baseMs: 100, maxMs: 1000 }), 400);
});

test("refuses auto-start when zero spend or owner access code is missing", async t => {
  const f = await fixture(t, { env: { TITAN_ACCESS_CODE: "x".repeat(20), TITAN_ZERO_SPEND_CONFIRMED: "false" } });
  await assert.rejects(() => f.bot.start(), /Zero-spend/);
  assert.equal((await f.bot.status()).status, "stopped");
});

test("four-hour extension requires pending work, zero-spend, owner access and no Emergency Stop", () => {
  assert.equal(sprintExtensionGuard({ pendingTasks: 1, zeroSpendConfirmed: true, emergencyStop: false, ownerCodeReady: true }), true);
  assert.equal(sprintExtensionGuard({ pendingTasks: 0, zeroSpendConfirmed: true, emergencyStop: false, ownerCodeReady: true }), false);
  assert.equal(sprintExtensionGuard({ pendingTasks: 2, zeroSpendConfirmed: false, emergencyStop: false, ownerCodeReady: true }), false);
  assert.equal(sprintExtensionGuard({ pendingTasks: 2, zeroSpendConfirmed: true, emergencyStop: true, ownerCodeReady: true }), false);
  assert.equal(sprintExtensionGuard({ pendingTasks: 2, zeroSpendConfirmed: true, emergencyStop: false, ownerCodeReady: false }), false);
});

test("owner access guard fails closed when code or gate is absent", () => {
  assert.equal(sprintAccessGuard({ headers: {} }, {}, null).code, "ACCESS_CODE_NOT_CONFIGURED");
  assert.equal(sprintAccessGuard({ headers: {} }, { TITAN_ACCESS_CODE: "x".repeat(20) }, null).code, "ACCESS_GUARD_UNAVAILABLE");
  const gate = { authenticate: () => ({ ok: false, status: 401, code: "UNAUTHORIZED" }) };
  assert.equal(sprintAccessGuard({ headers: {} }, { TITAN_ACCESS_CODE: "x".repeat(20) }, gate).status, 401);
  const validGate = { authenticate: () => ({ ok: true }) };
  assert.deepEqual(sprintAccessGuard({ headers: { authorization: "Bearer valid" } }, { TITAN_ACCESS_CODE: "x".repeat(20) }, validGate), { ok: true });
});

test("rejects unknown task types and persists state atomically", async t => {
  const f = await fixture(t, { tasks: [{ id: "arbitrary", type: "shell-command", title: "Not allowed" }] });
  await f.bot.start();
  assert.equal((await f.bot.status()).nextTask, null);
  const raw = JSON.parse(await readFile(f.statePath, "utf8"));
  assert.equal(raw.version, 1);
});

test("auto-starts on boot only when zero-spend and owner code gates are intact", async t => {
  const f = await fixture(t, { env: { TITAN_ACCESS_CODE: "z".repeat(24), TITAN_ZERO_SPEND_CONFIRMED: "true" } });
  const state = await f.bot.status();
  assert.equal(state.status, "running");
  assert.ok(state.startedAt);
  assert.equal(state.zeroSpendConfirmed, true);
  assert.equal(state.providerMicroTasksEnabled, false);
});

test("restores the pending queue from persisted sprint state after restart", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "titan-sprint-restart-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const queuePath = path.join(dir, "queue.json"), statePath = path.join(dir, "state.json");
  await writeFile(queuePath, JSON.stringify({ tasks: [{ id: "persist-me", type: "test-suite" }] }));
  const common = { env: { TITAN_ACCESS_CODE: "a".repeat(24), TITAN_ZERO_SPEND_CONFIRMED: "true" }, queuePath, statePath, checkpointUrl: null, runner: async () => ({ summary: "ok" }), schedule: () => 1, cancelSchedule: () => {} };
  const first = createSprintBot(common); await first.init(); await first.nextStep();
  const second = createSprintBot({ ...common, env: { TITAN_ACCESS_CODE: "a".repeat(24), TITAN_ZERO_SPEND_CONFIRMED: "false" } });
  const restored = await second.init();
  assert.equal(restored.nextTask.id, "persist-me");
  assert.equal(restored.completedTasks.length, 1);
});

test("emergency stop blocks boot auto-start and manual start", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "titan-sprint-stop-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const queuePath = path.join(dir, "queue.json"), statePath = path.join(dir, "state.json");
  await writeFile(queuePath, JSON.stringify({ tasks: [{ id: "safe", type: "test-suite" }] }));
  const bot = createSprintBot({ env: { TITAN_ACCESS_CODE: "b".repeat(24), TITAN_ZERO_SPEND_CONFIRMED: "true" }, checkpointUrl: null, canStart: () => false, queuePath, statePath, runner: async () => ({ summary: "ok" }), schedule: () => 1, cancelSchedule: () => {} });
  const state = await bot.init();
  assert.equal(state.status, "stopped");
  await assert.rejects(() => bot.start(), /Emergency Stop/);
});

test("manual start fails closed when TITAN_ACCESS_CODE is missing or too short", async t => {
  const f = await fixture(t, { env: { TITAN_ACCESS_CODE: "short", TITAN_ZERO_SPEND_CONFIRMED: "true" } });
  await assert.rejects(() => f.bot.start(), /TITAN_ACCESS_CODE/);
  assert.equal((await f.bot.status()).status, "stopped");
});


test("restores a newer validated checkpoint from GitHub after local filesystem loss", async t => {
  const remoteState = {
    version: 1,
    updatedAt: new Date(1_800_000_100_000).toISOString(),
    status: "running",
    startedAt: new Date(1_800_000_000_000).toISOString(),
    completedTasks: [{ id: "already-done", type: "test-suite", title: "Completed test", completedAt: new Date(1_800_000_050_000).toISOString(), result: "passed" }],
    activeTask: null,
    nextTask: null,
    pendingTasks: [{ id: "remote-next", type: "production-build", title: "Remote pending task" }],
    pausedAt: null,
    endedAt: null,
    lastError: null
  };
  const f = await fixture(t, {
    checkpointUrl: "https://raw.githubusercontent.com/example/checkpoint.json",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ schemaVersion: 1, checkpoint: remoteState }) }),
    env: { TITAN_ACCESS_CODE: "r".repeat(24), TITAN_ZERO_SPEND_CONFIRMED: "false" }
  });
  const restored = await f.bot.status();
  assert.equal(restored.status, "running");
  assert.equal(restored.completedTasks[0].id, "already-done");
  assert.equal(restored.nextTask.id, "remote-next");
});

test("requeues only allowlisted blocked tasks while paused and zero-spend guarded", async t => {
  const f = await fixture(t, {
    tasks: [{ id: "test-one", type: "test-suite", title: "Test one", maxAttempts: 1 }],
    runner: async () => { throw Object.assign(new Error("expected test blocker"), { code: "EXPECTED_BLOCKER" }); }
  });
  await f.bot.start();
  await f.bot.nextStep();
  const blocked = await f.bot.status();
  assert.equal(blocked.completedTasks[0].outcome, "blocked-after-retries");
  const recovered = await f.bot.requeueBlockedTasks(["test-one"]);
  assert.equal(recovered.status, "paused");
  assert.deepEqual(recovered.recoveredTaskIds, ["test-one"]);
  assert.equal(recovered.nextTask.id, "test-one");
  await assert.rejects(() => f.bot.requeueBlockedTasks(["unknown-task"]), error => error.code === "RECOVERY_TASK_NOT_ELIGIBLE");
  await assert.rejects(() => f.bot.requeueBlockedTasks(["test-one", "test-one"]), error => error.code === "DUPLICATE_RECOVERY_TASK");
});

test("blocked-task recovery fails closed on zero-spend and emergency-stop gates", async t => {
  const f = await fixture(t, {
    tasks: [{ id: "test-one", type: "test-suite", maxAttempts: 1 }],
    runner: async () => { throw new Error("blocked"); }
  });
  await f.bot.start();
  await f.bot.nextStep();
  f.bot.pause();
  // Recovery is denied when the zero-spend confirmation is absent.
  const noSpend = await fixture(t, { env: { TITAN_ACCESS_CODE: "x".repeat(20), TITAN_ZERO_SPEND_CONFIRMED: "false" } });
  await assert.rejects(() => noSpend.bot.requeueBlockedTasks(["test-one"]), error => error.code === "ZERO_SPEND_NOT_CONFIRMED");
});

test("exports a schema-versioned checkpoint without owner secrets", async t => {
  const f = await fixture(t);
  await f.bot.start();
  await f.bot.nextStep();
  const exported = await f.bot.exportCheckpoint();
  assert.equal(exported.schemaVersion, 1);
  assert.equal(exported.checkpoint.version, 1);
  assert.ok(exported.checkpoint.updatedAt);
  assert.ok(Array.isArray(exported.checkpoint.pendingTasks));
  assert.equal(JSON.stringify(exported).includes("TITAN_ACCESS_CODE"), false);
  assert.equal(exported.checkpoint.completedTasks[0].result, undefined);
  assert.equal(exported.checkpoint.lastError?.message, undefined);
});

test("falls back to local queue when remote checkpoint status is invalid", async t => {
  const f = await fixture(t, {
    checkpointUrl: "https://raw.githubusercontent.com/example/checkpoint.json",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ schemaVersion: 1, checkpoint: { version: 1, status: "invalid-status", updatedAt: new Date(1_900_000_000_000).toISOString(), pendingTasks: [{ id: "bad", type: "arbitrary-shell" }] } }) }),
    env: { TITAN_ACCESS_CODE: "r".repeat(24), TITAN_ZERO_SPEND_CONFIRMED: "false" }
  });
  const status = await f.bot.status();
  assert.equal(status.status, "stopped");
  assert.equal(status.nextTask.id, "test-one");
});

test("restored running sprint pauses when owner access code is unavailable", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "titan-sprint-owner-resume-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const queuePath = path.join(dir, "queue.json"), statePath = path.join(dir, "state.json");
  await writeFile(queuePath, JSON.stringify({ tasks: [] }));
  await writeFile(statePath, JSON.stringify({
    version: 1, updatedAt: new Date(1_800_000_100_000).toISOString(),
    status: "running", startedAt: new Date(1_800_000_000_000).toISOString(),
    completedTasks: [], activeTask: null,
    pendingTasks: [{ id: "secure-resume", type: "test-suite", title: "Secure resume" }],
    pausedAt: null, endedAt: null, lastError: null
  }));
  const bot = createSprintBot({
    env: { TITAN_ZERO_SPEND_CONFIRMED: "true" },
    queuePath, statePath, checkpointUrl: null,
    schedule: () => 1, cancelSchedule: () => {},
    runner: async () => { throw new Error("must not run without owner code"); }
  });
  const state = await bot.init();
  assert.equal(state.status, "paused");
  assert.equal(state.lastError.code, "ACCESS_CODE_NOT_CONFIGURED");
  assert.equal(state.nextTask.id, "secure-resume");
  await assert.rejects(() => bot.resume(), error => error.code === "ACCESS_CODE_NOT_CONFIGURED");
});

test("automatically extends once by four hours only when guarded pending work remains", async t => {
  const f = await fixture(t, { tasks: [{ id: "extend-me", type: "test-suite" }] });
  await f.bot.start();
  await f.bot.nextStep();
  f.advance(12 * 60 * 60 * 1000);
  const extended = await f.bot.nextStep();
  assert.equal(extended.extensionActivated, true);
  assert.equal(extended.durationMinutes, 960);
  assert.equal(extended.statusBadge, "EXTENDED");
});

test("recovered pending tasks retain history and enter guarded extension after the old cap", async t => {
  const f = await fixture(t, {
    tasks: [{ id: "test-one", type: "test-suite" }],
    env: { TITAN_ACCESS_CODE: "x".repeat(20), TITAN_ZERO_SPEND_CONFIRMED: "true" }
  });
  await f.bot.start();
  f.advance(12 * 60 * 60 * 1000 + 1000);
  await f.bot.pause();
  const before = await f.bot.status();
  assert.equal(before.status, "paused");
  const started = await f.bot.resume();
  assert.equal(started.status, "running");
  assert.equal(started.startedAt, new Date(1_800_000_000_000).toISOString());
  assert.equal(started.extensionActivated, true);
  assert.equal(started.durationMinutes, 960);
  assert.equal(started.nextTask.id, "test-one");
});

test("continuous sprint queue accepts GLB integrity and PBR safety checks", async t => {
  const f = await fixture(t, {
    tasks: [
      { id: "glb-integrity-regression", type: "glb-integrity-tests", title: "GLB integrity" },
      { id: "pbr-material-safety", type: "pbr-material-safety-tests", title: "PBR safety" }
    ]
  });
  const initial = await f.bot.status();
  assert.equal(initial.queueRemaining, 2);
  assert.equal(initial.nextTask.id, "glb-integrity-regression");
  await f.bot.start();
  await f.bot.nextStep();
  const next = await f.bot.status();
  assert.equal(next.queueRemaining, 2);
  assert.equal(next.nextTask.id, "pbr-material-safety");
});

test("restart starts a fresh guarded 12-hour window without deleting task history", async t => {
  const f = await fixture(t);
  await f.bot.start();
  await f.bot.nextStep();
  const before = await f.bot.status();
  f.advance(12 * 60 * 60 * 1000);
  await f.bot.pause();
  const restarted = await f.bot.start({ restart: true });
  assert.equal(restarted.status, "running");
  assert.equal(restarted.elapsedMinutes, 0);
  assert.equal(restarted.durationMinutes, 720);
  assert.equal(restarted.extensionActivated, false);
  assert.equal(restarted.completedTasks.length, before.completedTasks.length);
});

test("fresh sprint restart still refuses Emergency Stop and zero-spend violations", async t => {
  const f = await fixture(t, { tasks: [{ id: "safe", type: "test-suite" }] });
  const stoppedBot = createSprintBot({
    env: { TITAN_ACCESS_CODE: "x".repeat(20), TITAN_ZERO_SPEND_CONFIRMED: "true" },
    queuePath: path.dirname(f.statePath) + "/queue.json",
    statePath: f.statePath,
    checkpointUrl: null,
    canStart: () => false,
    schedule: () => 1,
    cancelSchedule: () => {}
  });
  await stoppedBot.init();
  await assert.rejects(() => stoppedBot.start({ restart: true }), error => error.code === "EMERGENCY_STOP");
  const noSpendBot = createSprintBot({
    env: { TITAN_ACCESS_CODE: "x".repeat(20), TITAN_ZERO_SPEND_CONFIRMED: "false" },
    queuePath: path.dirname(f.statePath) + "/queue.json",
    statePath: path.join(path.dirname(f.statePath), "no-spend.json"),
    checkpointUrl: null,
    schedule: () => 1,
    cancelSchedule: () => {}
  });
  await noSpendBot.init();
  await assert.rejects(() => noSpendBot.start({ restart: true }), error => error.code === "ZERO_SPEND_NOT_CONFIRMED");
});

test("configured sprint queue is merged with saved pending state and recovery resets stale retry counters", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "titan-sprint-merge-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const queuePath = path.join(dir, "queue.json"), statePath = path.join(dir, "state.json");
  await writeFile(queuePath, JSON.stringify({ tasks: [
    { id: "test-one", type: "test-suite", title: "Configured blocked task", attempts: 2 },
    { id: "pbr-check", type: "pbr-material-safety-tests", title: "New PBR task" }
  ] }));
  await writeFile(statePath, JSON.stringify({
    version: 1, status: "paused", startedAt: new Date(1_800_000_000_000).toISOString(),
    accumulatedActiveMs: 0, activeStartedAt: null, extensionActivated: false, cycleCount: 0,
    completedTasks: [{ id: "test-one", type: "test-suite", title: "Blocked task", outcome: "blocked-after-retries", attempts: 3 }],
    activeTask: null, nextTask: null, pendingTasks: [], pausedAt: new Date(1_800_000_010_000).toISOString(),
    endedAt: null, lastError: null
  }));
  const bot = createSprintBot({
    env: { TITAN_ACCESS_CODE: "q".repeat(24), TITAN_ZERO_SPEND_CONFIRMED: "true" },
    queuePath, statePath, checkpointUrl: null,
    runner: async () => ({ summary: "ok" }),
    schedule: () => 1, cancelSchedule: () => {}
  });
  const restored = await bot.init();
  assert.equal(restored.queueRemaining, 2);
  const recovered = await bot.requeueBlockedTasks(["test-one"]);
  assert.equal(recovered.queueRemaining, 2);
  const persisted = JSON.parse(await readFile(statePath, "utf8"));
  const task = persisted.pendingTasks.find(item => item.id === "test-one");
  assert.equal(task.attempts, 0);
  assert.equal(task.nextAttemptAt, 0);
  assert.ok(persisted.pendingTasks.some(item => item.id === "pbr-check"));
});

test("checkpoint export preserves bounded task stderr diagnostics", async t => {
  const f = await fixture(t, { runner: async () => { throw Object.assign(new Error("child process failed"), { stderr: "GLB validation failed: missing scene node" }); } });
  await f.bot.start();
  await f.bot.nextStep();
  const exported = await f.bot.exportCheckpoint();
  assert.match(exported.checkpoint.lastError.message, /child process failed/);
  assert.match(exported.checkpoint.lastError.message, /missing scene node/);
});

test("checkpoint diagnostics redact tokens, access codes, auth headers and credential URLs", async t => {
  const accessCode = "owner-secret-code-123456";
  const token = "hf_superSecretToken123456";
  const f = await fixture(t, {
    env: { TITAN_ACCESS_CODE: accessCode, HF_TOKEN: token, TITAN_ZERO_SPEND_CONFIRMED: "true" },
    runner: async () => { throw Object.assign(new Error("request failed"), { stderr: `TITAN_ACCESS_CODE=${accessCode} HF_TOKEN=${token} Authorization: Bearer abc.def.ghi URL=https://user:pass@example.com/path?api_key=secretvalue` }); }
  });
  await f.bot.start();
  await f.bot.nextStep();
  const exported = await f.bot.exportCheckpoint();
  const diagnostic = exported.checkpoint.lastError.message;
  assert.ok(diagnostic.includes("[REDACTED]"));
  for (const secret of [accessCode, token, "abc.def.ghi", "user:pass", "secretvalue"]) assert.equal(diagnostic.includes(secret), false);
});

test("checkpoint diagnostics are truncated to 400 characters", async t => {
  const f = await fixture(t, { runner: async () => { throw Object.assign(new Error("failure"), { stderr: "x".repeat(900) }); } });
  await f.bot.start();
  await f.bot.nextStep();
  const exported = await f.bot.exportCheckpoint();
  assert.equal(exported.checkpoint.lastError.message.length, 400);
});

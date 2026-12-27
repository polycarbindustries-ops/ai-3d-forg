import { mkdir, readFile, writeFile, rm, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { loadEncryptedState, saveEncryptedState, runBatch } from "./secureTaskRunner.js";
import { approvedHandlers } from "./handlers.js";
import { createSerialQueue } from "./serialQueue.js";

const sleep = ms => new Promise(resolveSleep => setTimeout(resolveSleep, ms));
const statePath = resolve(process.env.TITAN_RUNNER_STATE ?? ".titan-runner/state.enc");
const lockPath = statePath + ".worker-lock";
const healthPath = statePath.replace(/\.enc$/, ".health.json");
const secret = process.env.TITAN_RUNNER_KEY;
const once = process.argv.includes("--once");
const pollMs = Math.max(1000, Number(process.env.TITAN_RUNNER_POLL_MS ?? 5000));
let stopping = false;

async function acquireWorkerLock() {
  await mkdir(dirname(lockPath), { recursive: true });
  try {
    await mkdir(lockPath);
    await writeFile(resolve(lockPath, "owner.json"), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }), { mode: 0o600 });
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    // Recover a lock left by a crashed process on this same host.
    try {
      const owner = JSON.parse(await readFile(resolve(lockPath, "owner.json"), "utf8"));
      try { process.kill(owner.pid, 0); return false; }
      catch (probeError) {
        if (probeError.code !== "ESRCH") return false;
      }
      const stalePath = lockPath + ".stale-" + randomBytes(6).toString("hex");
      await rename(lockPath, stalePath);
      try {
        await mkdir(lockPath);
        await writeFile(resolve(lockPath, "owner.json"), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }), { mode: 0o600 });
        return true;
      } finally {
        await rm(stalePath, { recursive: true, force: true });
      }
    } catch {
      // An incomplete lock may belong to a process between mkdir and owner write.
      return false;
    }
  }
}

async function writeHealth(status, extra = {}) {
  await mkdir(dirname(healthPath), { recursive: true });
  const temp = healthPath + "." + randomBytes(4).toString("hex") + ".tmp";
  await writeFile(temp, JSON.stringify({ status, pid: process.pid, updatedAt: new Date().toISOString(), ...extra }, null, 2), { mode: 0o600 });
  await rename(temp, healthPath);
}

async function loadState() {
  const state = await loadEncryptedState(statePath, secret);
  if (!state) throw new Error("No encrypted queue found. Use enqueue.js to add tasks first.");
  if (state.schemaVersion !== 1 || !Array.isArray(state.tasks)) throw new Error("Unsupported runner queue schema");
  for (const task of state.tasks) if (task.status === "RUNNING") task.status = "READY";
  return state;
}

async function cycle() {
  const state = await loadState();
  const ready = state.tasks.some(task => task.status === "READY" || task.status === "PLANNED");
  if (!ready) {
    await writeHealth("idle", { total: state.tasks.length, passed: state.tasks.filter(t=>t.status==="PASSED").length, failed: state.tasks.filter(t=>t.status==="FAILED").length, blocked: state.tasks.filter(t=>t.status==="BLOCKED").length });
    return state;
  }
  const persistUpdate = createSerialQueue();
  const result = await runBatch({
    tasks: state.tasks,
    handlers: approvedHandlers,
    concurrency: 10,
    onUpdate: async updated => {
      const index = state.tasks.findIndex(task => task.id === updated.id);
      if (index >= 0) state.tasks[index] = updated;
      await persistUpdate(async () => {
        await saveEncryptedState(statePath, structuredClone(state), secret);
        await writeHealth("working", { currentTask: updated.id, currentStatus: updated.status, total: state.tasks.length });
      });
    }
  });
  state.tasks = result.tasks;
  await saveEncryptedState(statePath, state, secret);
  await writeHealth("cycle_complete", result.summary);
  return state;
}

async function main() {
  if (!secret) throw new Error("TITAN_RUNNER_KEY is required; provide a 32-byte key via environment variable, never commit it.");
  if (!await acquireWorkerLock()) throw new Error("Another TITAN runner process appears to be active; refusing a second worker.");
  process.on("SIGINT", () => { stopping = true; });
  process.on("SIGTERM", () => { stopping = true; });
  try {
    do {
      await cycle();
      if (once || stopping) break;
      await sleep(pollMs);
    } while (!stopping);
    const finalState = await loadState();
    await writeHealth("stopped", { total: finalState.tasks.length, passed: finalState.tasks.filter(t => t.status === "PASSED").length, failed: finalState.tasks.filter(t => t.status === "FAILED").length, blocked: finalState.tasks.filter(t => t.status === "BLOCKED").length });
  } finally {
    await rm(lockPath, { recursive: true, force: true });
  }
}

main().catch(async error => {
  try { await writeHealth("error", { error: String(error?.message ?? error).slice(0, 500) }); } catch {}
  process.stderr.write("TITAN runner stopped: " + (error?.message ?? error) + "\n");
  process.exitCode = 1;
});

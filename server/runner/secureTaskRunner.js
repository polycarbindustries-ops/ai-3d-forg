import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile, rm } from "node:fs/promises";
import { dirname } from "node:path";

const VERSION = 1;
const MAX_CONCURRENCY = 10;
const MAX_ATTEMPTS = 3;

function keyBytes(value) {
  if (typeof value !== "string") throw new Error("TITAN_RUNNER_KEY is required");
  const key = /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, "hex") : Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("TITAN_RUNNER_KEY must encode exactly 32 bytes");
  return key;
}

export function encryptState(state, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(state), "utf8"), cipher.final()]);
  return JSON.stringify({ version: VERSION, algorithm: "aes-256-gcm", iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: ciphertext.toString("base64") });
}

export function decryptState(serialized, secret) {
  const envelope = JSON.parse(serialized);
  if (envelope.version !== VERSION || envelope.algorithm !== "aes-256-gcm") throw new Error("Unsupported encrypted state format");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(secret), Buffer.from(envelope.iv, "base64"));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]).toString("utf8"));
}

export async function saveEncryptedState(path, state, secret) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + ".tmp-" + randomBytes(6).toString("hex");
  try {
    await writeFile(temporary, encryptState(state, secret), { mode: 0o600, flag: "wx" });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function loadEncryptedState(path, secret) {
  try { return decryptState(await readFile(path, "utf8"), secret); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function normalizeTask(task) {
  if (!task || !Number.isInteger(task.id) || task.id < 1 || typeof task.handler !== "string" || !task.handler) throw new Error("Each task needs a positive integer id and a registered handler name");
  return { ...task, attempts: Number.isInteger(task.attempts) ? task.attempts : 0, maxAttempts: Math.min(MAX_ATTEMPTS, Math.max(1, Number.isInteger(task.maxAttempts) ? task.maxAttempts : MAX_ATTEMPTS)), status: task.status ?? "READY" };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function runBatch({ tasks, handlers, concurrency = MAX_CONCURRENCY, onUpdate = async () => {}, retryBaseMs = 25 }) {
  if (!Array.isArray(tasks) || !handlers || typeof handlers !== "object") throw new Error("tasks and handlers are required");
  const limit = Math.min(MAX_CONCURRENCY, Math.max(1, Math.floor(concurrency)));
  const records = tasks.map(normalizeTask);
  const byId = new Map(records.map(task => [task.id, task]));
  if (byId.size !== records.length) throw new Error("Duplicate task ids are not allowed");
  const completed = new Set(records.filter(t => t.status === "PASSED").map(t => t.id));
  const terminal = new Set(["PASSED", "FAILED", "BLOCKED", "RETIRED"]);
  let active = 0;
  let peakConcurrency = 0;

  async function execute(task) {
    const handler = handlers[task.handler];
    if (typeof handler !== "function") {
      task.status = "BLOCKED"; task.reason = "No approved handler registered"; await onUpdate({ ...task }); return;
    }
    while (task.attempts < task.maxAttempts) {
      task.status = "RUNNING"; task.attempts += 1; await onUpdate({ ...task });
      try {
        const result = await handler(task);
        if (!result || result.passed !== true) {
          // Preserve bounded structured evidence from failed handlers so operators can
          // diagnose the underlying command failure without rerunning blind.
          task.evidence = result && typeof result === "object" ? (result.evidence ?? null) : null;
          throw new Error(result?.error ?? result?.summary ?? "Handler did not return passed:true");
        }
        task.status = "PASSED"; task.result = result.summary ?? "Acceptance handler passed"; task.evidence = result.evidence ?? null;
        completed.add(task.id); await onUpdate({ ...task }); return;
      } catch (error) {
        task.error = String(error?.message ?? error).slice(0, 1000);
        if (task.attempts >= task.maxAttempts) { task.status = "FAILED"; await onUpdate({ ...task }); return; }
        await sleep(retryBaseMs * (2 ** (task.attempts - 1)));
      }
    }
    task.status = "FAILED"; await onUpdate({ ...task });
  }

  async function worker() {
    while (true) {
      let next = null;
      for (const task of records) {
        if (task.status !== "READY" && task.status !== "PLANNED") continue;
        const deps = task.dependsOn ?? [];
        const missingExternal = deps.some(id => !byId.has(id) && !completed.has(id));
        if (missingExternal) {
          task.status = "BLOCKED"; task.reason = "A dependency outside this batch has not been verified as passed"; await onUpdate({ ...task }); continue;
        }
        if (deps.every(id => completed.has(id))) { next = task; break; }
      }
      if (!next) {
        if (active === 0) {
          for (const task of records) {
            if (!terminal.has(task.status) && task.status !== "RUNNING") {
              task.status = "BLOCKED"; task.reason = "Dependency cycle or unresolved dependency"; await onUpdate({ ...task });
            }
          }
          return;
        }
        await sleep(2);
        continue;
      }
      active += 1; peakConcurrency = Math.max(peakConcurrency, active);
      try { await execute(next); } finally { active -= 1; }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return { tasks: records, summary: { total: records.length, passed: records.filter(t => t.status === "PASSED").length, failed: records.filter(t => t.status === "FAILED").length, blocked: records.filter(t => t.status === "BLOCKED").length, concurrencyLimit: limit, peakConcurrency } };
}

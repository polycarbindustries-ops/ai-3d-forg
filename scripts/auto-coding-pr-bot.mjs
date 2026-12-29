import { appendFile, lstat, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const QUEUE_PATH = "tasks/auto-coding-queue.json";
const ROADMAP_PATH = "tasks/jungle-ludo-roadmap-100.json";
const MAX_TARGET_BYTES = 24 * 1024;
const DEFAULT_MODEL = "@cf/meta/llama-3.1-8b-instruct";

export function parseQueue(raw) {
  const queue = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!queue || queue.version !== 1 || !Array.isArray(queue.tasks)) {
    throw new Error("Invalid auto-coding queue schema.");
  }
  const ids = new Set();
  for (const task of queue.tasks) {
    if (!task || typeof task.id !== "string" || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(task.id)) {
      throw new Error("Queue task has an invalid id.");
    }
    if (ids.has(task.id)) throw new Error("Queue task ids must be unique.");
    ids.add(task.id);
    for (const key of ["title", "targetFile", "instructions"]) {
      if (typeof task[key] !== "string" || !task[key].trim()) {
        throw new Error(`Queue task ${task.id} has invalid ${key}.`);
      }
    }
    if (!["pending", "pr_opened", "done"].includes(task.status)) {
      throw new Error(`Queue task ${task.id} has invalid status.`);
    }
  }
  return queue;
}

const SAFE_ROADMAP_TASKS = Object.freeze({
  "jl-008": {
    id: "jungle-ludo-mobile-asset-budget-tests",
    title: "Add mobile-safe size and integrity budgets for local Jungle Ludo GLBs",
    targetFile: "tests/unit/jungleLudoPawns.test.js",
    instructions: "Add deterministic read-only tests for all nine local Jungle Ludo GLB files. Verify each file exists, has a valid GLB 2.0 header and declared length, each is below 1 MiB, and the combined asset payload is below 1 MiB. Preserve existing tests. Do not edit production modules or binary assets."
  },
  "jl-014": {
    id: "jungle-ludo-prop-asset-budget-tests",
    title: "Add budget checks for Jungle Ludo environment prop GLBs",
    targetFile: "tests/unit/jungleLudoPawns.test.js",
    instructions: "Add deterministic read-only tests for jungle_tree.glb, wooden_dice.glb, and pedestal.glb. Verify each local file exists, has GLB 2.0 magic/version/length metadata, and remains below 256 KiB. Preserve existing tests and do not edit production modules or binary assets."
  }
});

export function selectNextPendingTask(queue, excludedTaskIds = []) {
  const excluded = new Set(excludedTaskIds);
  return parseQueue(queue).tasks.find(task => task.status === "pending" && !excluded.has(task.id)) ?? null;
}

export function replenishQueueFromRoadmap(queue, roadmap) {
  const parsedQueue = parseQueue(queue);
  const document = typeof roadmap === "string" ? JSON.parse(roadmap) : structuredClone(roadmap);
  if (!document || document.version !== 1 || !Array.isArray(document.tasks)) {
    throw new Error("Invalid Jungle Ludo roadmap schema.");
  }
  const alreadyQueued = new Set(parsedQueue.tasks.map(task => task.roadmapTaskId).filter(Boolean));
  for (const roadmapTask of document.tasks) {
    const template = SAFE_ROADMAP_TASKS[roadmapTask?.id];
    if (!template || roadmapTask.status !== "pending" || alreadyQueued.has(roadmapTask.id)) continue;
    const task = { ...template, roadmapTaskId: roadmapTask.id, status: "pending" };
    parsedQueue.tasks.push(task);
    return { queue: parsedQueue, task };
  }
  return { queue: parsedQueue, task: null };
}

export function resolveAllowedTarget(targetFile, root = process.cwd()) {
  if (typeof targetFile !== "string" || !/^tests\/unit\/[a-zA-Z0-9._-]+\.test\.js$/.test(targetFile)) {
    throw new Error("Target file is outside the approved unit-test allowlist.");
  }
  const absolute = path.resolve(root, targetFile);
  const relative = path.relative(path.resolve(root), absolute);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Target file escapes the repository root.");
  }
  return absolute;
}

export function getCloudflareConfig(env = process.env) {
  if (env.TITAN_ZERO_SPEND_CONFIRMED !== "true") {
    return { ok: false, reason: "TITAN_ZERO_SPEND_CONFIRMED is not explicitly true." };
  }
  if (env.CLOUDFLARE_WORKERS_AI_FREE_TIER_CONFIRMED !== "true") {
    return { ok: false, reason: "CLOUDFLARE_WORKERS_AI_FREE_TIER_CONFIRMED is not explicitly true." };
  }
  const missing = [];
  if (!env.CLOUDFLARE_ACCOUNT_ID) missing.push("CLOUDFLARE_ACCOUNT_ID");
  if (!env.CLOUDFLARE_API_TOKEN) missing.push("CLOUDFLARE_API_TOKEN");
  if (missing.length) {
    return { ok: false, reason: `missing required GitHub secrets: ${missing.join(", ")}` };
  }
  return {
    ok: true,
    accountId: env.CLOUDFLARE_ACCOUNT_ID,
    apiToken: env.CLOUDFLARE_API_TOKEN,
    model: env.CLOUDFLARE_WORKERS_AI_MODEL || DEFAULT_MODEL
  };
}

function extractModelText(payload) {
  const response = payload?.result?.response ?? payload?.result?.output_text ?? payload?.response;
  if (typeof response !== "string" || !response.trim()) {
    throw new Error("LLM response did not contain text.");
  }
  let parsed;
  try {
    parsed = JSON.parse(response);
  } catch {
    throw new Error("LLM response was not valid JSON.");
  }
  if (!parsed || typeof parsed.content !== "string" || !parsed.content.trim()) {
    throw new Error("LLM response did not contain a file content string.");
  }
  return parsed.content;
}

export async function generateProposedContent({ task, currentContent, config, fetchImpl = fetch }) {
  const modelPath = String(config.model).split("/").map(encodeURIComponent).join("/");
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId)}/ai/run/${modelPath}`;
  const prompt = [
    "You are a constrained code-editing assistant.",
    "Return ONLY a JSON object with one property named content containing the complete updated target file as a string.",
    "Do not return markdown fences or explanations.",
    "Only edit the one supplied target file. Preserve existing content and make the smallest change that follows the task.",
    "Do not add dependencies, network calls, credentials, workflow changes, or edits to any other file.",
    `Task: ${task.title}`,
    `Instructions: ${task.instructions}`,
    `Target file: ${task.targetFile}`,
    "Current target file content:",
    currentContent
  ].join("\n\n");
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.apiToken}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({ messages: [{ role: "user", content: prompt }] })
  });
  if (!response.ok) {
    throw new Error(`Cloudflare Workers AI returned HTTP ${response.status}.`);
  }
  return extractModelText(await response.json());
}

export async function runAutoCodingBot({
  root = process.cwd(),
  env = process.env,
  fetchImpl = fetch,
  log = console.log
} = {}) {
  const queueFile = path.resolve(root, QUEUE_PATH);
  let queue = parseQueue(await readFile(queueFile, "utf8"));
  const existingTaskIds = String(env.EXISTING_AUTO_CODE_TASK_IDS || "").split(",").map(value => value.trim()).filter(Boolean);
  let task = selectNextPendingTask(queue, existingTaskIds);
  if (!task && existingTaskIds.length) {
    log("AUTO-CODING: pending task branches already exist; waiting for their PRs instead of opening duplicates.");
    return { skipped: true, reason: "existing-task-branches" };
  }

  const config = getCloudflareConfig(env);
  if (!config.ok) {
    log(`AUTO-CODING: skipped safely; free-tier LLM configuration unavailable (${config.reason})`);
    return { skipped: true, reason: "llm-not-configured" };
  }

  if (!task) {
    const roadmapFile = path.resolve(root, ROADMAP_PATH);
    const roadmap = JSON.parse(await readFile(roadmapFile, "utf8"));
    const replenished = replenishQueueFromRoadmap(queue, roadmap);
    queue = replenished.queue;
    task = replenished.task;
    if (!task) {
      log("AUTO-CODING: no pending queue task or approved safe roadmap task; nothing to do.");
      return { skipped: true, reason: "no-pending-task" };
    }
  }

  const target = resolveAllowedTarget(task.targetFile, root);
  const fileInfo = await lstat(target);
  if (!fileInfo.isFile() || fileInfo.isSymbolicLink()) {
    throw new Error("Target must be a regular file; symlinks are not allowed.");
  }
  const currentContent = await readFile(target, "utf8");
  const proposedContent = await generateProposedContent({ task, currentContent, config, fetchImpl });
  if (Buffer.byteLength(proposedContent, "utf8") > MAX_TARGET_BYTES) {
    throw new Error("Proposed target file exceeds the bounded 24 KiB edit limit.");
  }
  if (proposedContent === currentContent) {
    throw new Error("LLM proposal made no change; refusing to open an empty PR.");
  }

  await writeFile(target, proposedContent, "utf8");
  task.status = "pr_opened";
  await writeFile(queueFile, `${JSON.stringify(queue, null, 2)}\n`, "utf8");

  const taskId = task.id;
  const targetFile = task.targetFile;
  const outputPath = env.GITHUB_OUTPUT;
  if (outputPath) {
    await appendFile(outputPath, `task_id=${taskId}\ntarget_file=${targetFile}\n`, "utf8");
  }
  log(`AUTO-CODING: prepared bounded proposal for task ${taskId} (${targetFile}); PR workflow will validate it.`);
  return { skipped: false, taskId, targetFile };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  runAutoCodingBot().catch(error => {
    console.error(`AUTO-CODING: stopped safely — ${error.message}`);
    process.exitCode = 1;
  });
}

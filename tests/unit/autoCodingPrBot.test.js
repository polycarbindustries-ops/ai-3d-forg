import test from "node:test";
import assert from "node:assert/strict";
import {
  getCloudflareConfig,
  parseQueue,
  resolveAllowedTarget,
  selectNextPendingTask,
  replenishQueueFromRoadmap
} from "../../scripts/auto-coding-pr-bot.mjs";

const validQueue = {
  version: 1,
  tasks: [
    {
      id: "first-safe-task",
      title: "Add a focused test",
      targetFile: "tests/unit/example.test.js",
      instructions: "Add one deterministic assertion.",
      status: "pending"
    },
    {
      id: "second-safe-task",
      title: "Another focused test",
      targetFile: "tests/unit/other.test.js",
      instructions: "Add another deterministic assertion.",
      status: "pending"
    }
  ]
};

test("queue parser accepts the minimal schema and pending statuses", () => {
  assert.equal(parseQueue(JSON.stringify(validQueue)).tasks.length, 2);
});

test("queue parser rejects duplicate ids and unsupported statuses", () => {
  const duplicate = structuredClone(validQueue);
  duplicate.tasks[1].id = duplicate.tasks[0].id;
  assert.throws(() => parseQueue(duplicate), /unique/);
  const invalid = structuredClone(validQueue);
  invalid.tasks[0].status = "running";
  assert.throws(() => parseQueue(invalid), /invalid status/);
});

test("selector chooses the first pending task and ignores opened or done tasks", () => {
  const queue = structuredClone(validQueue);
  queue.tasks[0].status = "pr_opened";
  queue.tasks[1].status = "pending";
  assert.equal(selectNextPendingTask(queue).id, "second-safe-task");
  queue.tasks[1].status = "done";
  assert.equal(selectNextPendingTask(queue), null);
});

test("target guard permits only one existing-style unit test path", () => {
  assert.equal(
    resolveAllowedTarget("tests/unit/agentPlanHttpStatus.test.js", "/repo"),
    "/repo/tests/unit/agentPlanHttpStatus.test.js"
  );
  for (const target of [
    "../server/sprintBot.js",
    "server/sprintBot.js",
    ".github/workflows/ci.yml",
    "package-lock.json",
    "tests/unit/../../server/server.js",
    "tests/unit/not-a-test.js"
  ]) {
    assert.throws(() => resolveAllowedTarget(target, "/repo"), /allowlist/);
  }
});

test("LLM config fails closed unless both zero-spend and free-tier confirmations are explicit", () => {
  assert.equal(getCloudflareConfig({}).ok, false);
  assert.equal(getCloudflareConfig({
    TITAN_ZERO_SPEND_CONFIRMED: "true",
    CLOUDFLARE_ACCOUNT_ID: "account",
    CLOUDFLARE_API_TOKEN: "token"
  }).ok, false);
  assert.equal(getCloudflareConfig({
    TITAN_ZERO_SPEND_CONFIRMED: "true",
    CLOUDFLARE_WORKERS_AI_FREE_TIER_CONFIRMED: "true",
    CLOUDFLARE_ACCOUNT_ID: "account",
    CLOUDFLARE_API_TOKEN: "token"
  }).ok, true);
});

test("Cloudflare configuration reports each missing secret name without exposing values", () => {
  const result = getCloudflareConfig({
    TITAN_ZERO_SPEND_CONFIRMED: "true",
    CLOUDFLARE_WORKERS_AI_FREE_TIER_CONFIRMED: "true"
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /CLOUDFLARE_ACCOUNT_ID/);
  assert.match(result.reason, /CLOUDFLARE_API_TOKEN/);
  assert.equal(result.reason.includes("account-secret-value"), false);
});

test("selector skips tasks that already have remote auto-code branches", () => {
  assert.equal(selectNextPendingTask(validQueue, ["first-safe-task"]).id, "second-safe-task");
  assert.equal(selectNextPendingTask(validQueue, ["first-safe-task", "second-safe-task"]), null);
});

test("roadmap replenishment selects only explicitly allowlisted safe test tasks once", () => {
  const queue = { version: 1, tasks: structuredClone(validQueue.tasks).map(task => ({ ...task, status: "done" })) };
  const roadmap = {
    version: 1,
    tasks: [
      { id: "jl-002", status: "pending" },
      { id: "jl-008", status: "pending" },
      { id: "jl-014", status: "pending" }
    ]
  };
  const first = replenishQueueFromRoadmap(queue, roadmap);
  assert.equal(first.task.roadmapTaskId, "jl-008");
  assert.equal(first.task.targetFile, "tests/unit/jungleLudoPawns.test.js");
  const second = replenishQueueFromRoadmap(first.queue, roadmap);
  assert.equal(second.task.roadmapTaskId, "jl-014");
  const third = replenishQueueFromRoadmap(second.queue, roadmap);
  assert.equal(third.task, null);
});

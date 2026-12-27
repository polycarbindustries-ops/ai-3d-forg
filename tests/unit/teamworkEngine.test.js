import test from "node:test";
import assert from "node:assert/strict";
import { createTeamPlan, runTeamwork } from "../../server/ai/teamworkEngine.js";

const adapters = Object.fromEntries(["chatgpt", "claude", "gemini"].map(model => [
  model,
  async ({ stage, input }) => `${model} ${stage}: ${input}`
]));

test("team plan assigns distinct ownership and shared decision stages", () => {
  const plan = createTeamPlan({ task: "Design a safe feature" });
  assert.equal(plan.success, true);
  assert.deepEqual(plan.team.map(member => member.id), ["chatgpt", "claude", "gemini"]);
  assert.equal(plan.stages.find(stage => stage.id === "decision").owner, "chatgpt");
  assert.equal(plan.decisionPolicy.noSilentDisagreement, true);
  assert.equal(plan.costPolicy.paidFallbackAllowed, false);
});

test("team plan validates required task and input bounds", () => {
  assert.equal(createTeamPlan({ task: " " }).code, "TASK_REQUIRED");
  assert.equal(createTeamPlan({ task: "x".repeat(12001) }).code, "INPUT_TOO_LARGE");
});

test("teamwork refuses live calls until free tier is confirmed and cost guard enabled", async () => {
  const noFreeConfirmation = await runTeamwork({ task: "test", adapters, liveCallsEnabled: true });
  assert.equal(noFreeConfirmation.code, "FREE_TIER_CONFIRMATION_REQUIRED");
  const disabled = await runTeamwork({ task: "test", adapters, freeTierConfirmed: true });
  assert.equal(disabled.code, "LIVE_CALLS_DISABLED");
});

test("teamwork requires all three model adapters", async () => {
  const result = await runTeamwork({
    task: "test", adapters: { chatgpt: adapters.chatgpt },
    freeTierConfirmed: true, liveCallsEnabled: true
  });
  assert.equal(result.code, "TEAM_MEMBER_UNAVAILABLE");
  assert.deepEqual(result.missing.sort(), ["claude", "gemini"]);
});

test("teamwork runs plan, independent work, cross-review and final decision", async () => {
  const result = await runTeamwork({
    task: "Create a test plan",
    context: "No paid usage",
    adapters,
    freeTierConfirmed: true,
    liveCallsEnabled: true
  });
  assert.equal(result.success, true);
  assert.equal(result.status, "decision-ready");
  assert.equal(result.audit.length, 6);
  assert.ok(result.contributions.claudeReview.includes("claude cross-review"));
  assert.ok(result.contributions.geminiReview.includes("gemini cross-review"));
  assert.equal(result.humanApprovalRequired, true);
});

test("teamwork rejects malformed adapter output", async () => {
  const bad = { ...adapters, chatgpt: async () => ({ unexpected: true }) };
  await assert.rejects(runTeamwork({
    task: "test", adapters: bad, freeTierConfirmed: true, liveCallsEnabled: true
  }), error => error.code === "INVALID_MODEL_RESPONSE");
});

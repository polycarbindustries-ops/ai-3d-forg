import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPlan, getAgentPlanHttpStatus } from "../../server/agent/masterAgent.js";

test("invalid agent plan statuses map to HTTP 400", () => {
  for (const status of ["invalid-input", "invalid-output-style", "invalid-prompt"]) {
    assert.equal(getAgentPlanHttpStatus({ success: false, status }), 400);
  }
});

test("empty, whitespace-only, non-string and oversized prompts are rejected", async () => {
  for (const prompt of ["", "   ", null, 42, "x".repeat(4001)]) {
    const plan = await buildAgentPlan({ inputType: "image", outputStyle: "standard", prompt });
    assert.equal(plan.status, "invalid-prompt");
    assert.equal(getAgentPlanHttpStatus(plan), 400);
  }
});

test("invalid output style is rejected before provider or research work", async () => {
  const plan = await buildAgentPlan({ inputType: "image", outputStyle: "premium", prompt: "A chair" });
  assert.equal(plan.status, "invalid-output-style");
  assert.equal(getAgentPlanHttpStatus(plan), 400);
});

test("unavailable generation engine maps to HTTP 503", () => {
  assert.equal(getAgentPlanHttpStatus({ success: false, status: "engine-unavailable" }), 503);
});

test("successful plan maps to HTTP 200 and unexpected failed plan is not success", () => {
  assert.equal(getAgentPlanHttpStatus({ success: true, status: "planned" }), 200);
  assert.equal(getAgentPlanHttpStatus({ success: false, status: "unexpected-error" }), 422);
  assert.equal(getAgentPlanHttpStatus(null), 400);
});

test("agent plan does not wait for external research and labels it advisory-only", async () => {
  const started = Date.now();
  const plan = await buildAgentPlan({
    inputType: "image",
    outputStyle: "standard",
    prompt: "A simple test object"
  }, { research: () => new Promise(() => {}) });
  assert.equal(plan.success, true);
  assert.equal(plan.research.status, "pending");
  assert.equal(plan.research.note.includes("asynchronously"), true);
  assert.ok(Date.now() - started < 1500, "plan should not wait for remote research");
});

test("HTTP status mapping handles undefined and empty result objects", () => {
  assert.equal(getAgentPlanHttpStatus(undefined), 400);
  assert.equal(getAgentPlanHttpStatus({}), 200);
});

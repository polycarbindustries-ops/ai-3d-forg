import test from "node:test";
import assert from "node:assert/strict";
import { getAgentPlanHttpStatus } from "../../server/agent/masterAgent.js";

test("invalid agent plan statuses map to HTTP 400", () => {
  for (const status of ["invalid-input", "invalid-output-style", "invalid-prompt"]) {
    assert.equal(getAgentPlanHttpStatus({ success: false, status }), 400);
  }
});

test("unavailable generation engine maps to HTTP 503", () => {
  assert.equal(getAgentPlanHttpStatus({ success: false, status: "engine-unavailable" }), 503);
});

test("successful plan maps to HTTP 200 and unexpected failed plan is not success", () => {
  assert.equal(getAgentPlanHttpStatus({ success: true, status: "planned" }), 200);
  assert.equal(getAgentPlanHttpStatus({ success: false, status: "unexpected-error" }), 422);
  assert.equal(getAgentPlanHttpStatus(null), 400);
});

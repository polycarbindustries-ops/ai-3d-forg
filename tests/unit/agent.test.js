import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPlan } from "../../server/agent/masterAgent.js";

test("agent rejects unsupported input types", async () => {
  const result = await buildAgentPlan({ inputType: "audio", prompt: "" });
  assert.equal(result.success, false);
  assert.equal(result.status, "invalid-input");
});

test("agent selects configured image engine without network research when prompt is empty", async () => {
  const result = await buildAgentPlan({ inputType: "image", prompt: "" });
  assert.equal(result.success, true);
  assert.equal(result.selectedEngine.id, "hunyuan3d-2-shape");
  assert.equal(result.research.status, "skipped");
});

test("agent reports text-to-3D as unavailable rather than selecting an engine", async () => {
  const result = await buildAgentPlan({ inputType: "text", prompt: "" });
  assert.equal(result.success, false);
  assert.equal(result.status, "engine-unavailable");
});

test("agent selects the textured image engine when requested", async () => {
  const result = await buildAgentPlan({ inputType: "image", outputStyle: "textured", prompt: "" });
  assert.equal(result.success, true);
  assert.equal(result.selectedEngine.id, "hunyuan3d-2.1-textured");
});

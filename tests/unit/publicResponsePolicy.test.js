import test from "node:test";
import assert from "node:assert/strict";
import { toPublicAgentPlan, toPublicGenerationResult } from "../../server/security/publicResponsePolicy.js";

test("public plan omits internal engine, provider and endpoint metadata recursively", () => {
  const result = toPublicAgentPlan({
    success: true,
    status: "engine-unavailable",
    selectedEngine: { name: "Internal Model", endpoint: "https://private.example/run", id: "private-id" },
    alternatives: [{ provider: "Internal Provider", endpoint: "https://backup.example" }],
    availableEngines: [{ name: "Internal Candidate", endpoint: "https://candidate.example" }],
    research: {
      provider: "Internal Search Provider",
      summary: "Evidence-based summary",
      sources: [{ title: "Public reference", url: "https://example.org/source", provider: "Internal Index" }]
    }
  });
  assert.equal(result.generationAvailable, true);
  assert.equal(result.status, "planned");
  assert.equal("selectedEngine" in result, false);
  assert.equal("alternatives" in result, false);
  assert.equal("availableEngines" in result, false);
  assert.equal(result.note.includes("Wikipedia"), false);
  assert.equal("provider" in result.research, false);
  assert.equal("provider" in result.research.sources[0], false);
  assert.equal(result.research.sources[0].url, "https://example.org/source");
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});

test("public plan reports unavailable generation without exposing internal routing", () => {
  const result = toPublicAgentPlan({ status: "engine-unavailable", selectedEngine: null, message: "Plan ready" });
  assert.equal(result.generationAvailable, false);
  assert.equal(result.status, "planned");
  assert.equal(JSON.stringify(result).includes("selectedEngine"), false);
});

test("public generation response exposes only user-needed output fields", () => {
  const result = toPublicGenerationResult({
    success: true, modelUrl: "https://models.example/model.glb", textured: true,
    format: "glb", provider: "private-provider", endpoint: "/private-route",
    fallbackUsed: true, fallbackFrom: "private-model", fallbackReason: "quota"
  });
  assert.deepEqual(result, {
    success: true, modelUrl: "https://models.example/model.glb",
    textured: true, format: "glb", fallbackUsed: true,
    message: "A compatible generation path was selected automatically."
  });
});

test("public generation response rejects invalid or non-HTTPS model URLs", () => {
  assert.equal(toPublicGenerationResult({ success: false }).success, false);
  assert.equal(toPublicGenerationResult({ success: true, modelUrl: "http://example.org/model.glb" }).success, false);
});

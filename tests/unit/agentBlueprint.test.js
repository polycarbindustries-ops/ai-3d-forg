import test from "node:test";
import assert from "node:assert/strict";
import { renderAgentBlueprint } from "../../www/js/agentBlueprint.js";

test("renders the design blueprint and execution plan", () => {
  const html = renderAgentBlueprint({
    status: "planned",
    objectAnalysis: { category: "vehicle" },
    promptAnalysis: { detailLevel: "high" },
    designBlueprint: {
      suggestedParts: ["body", "wheels"],
      geometryPlan: { topology: "clean mesh" },
      materialPlan: { required: true, suggested: ["metal"] },
      qualityTargets: ["valid GLB"]
    },
    steps: ["Analyze input", "Select engine"],
    recoveryStrategies: [{ description: "Stop safely" }]
  });
  assert.match(html, /3D DESIGN BLUEPRINT/);
  assert.match(html, /vehicle/);
  assert.match(html, /clean mesh/);
  assert.match(html, /valid GLB/);
  assert.match(html, /Stop safely/);
  assert.match(html, /not a completed 3D model/);
});

test("escapes untrusted plan text before producing HTML", () => {
  const html = renderAgentBlueprint({
    designBlueprint: {
      objectCategory: "<img src=x onerror=alert(1)>",
      suggestedParts: ["<script>alert(1)</script>"],
      geometryPlan: { topology: "\"><svg onload=alert(1)>" },
      materialPlan: { suggested: ["<b>unsafe</b>"] }
    }
  });
  assert.doesNotMatch(html, /<script>/i);
  assert.doesNotMatch(html, /<img/i);
  assert.doesNotMatch(html, /<svg/i);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img/);
});

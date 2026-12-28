import test from "node:test";
import assert from "node:assert/strict";
import { getSprintRelayStatus, recordSprintRelayHeartbeat } from "../../server/sprintRelay.js";

test("sprint relay records bounded heartbeat state without exposing credentials", () => {
  const result = recordSprintRelayHeartbeat({
    runUrl: "https://github.com/polycarbindustries-ops/ai-3d-forg/actions/runs/123",
    pendingJobs: 4,
    failedChecks: ["Render /health", "x".repeat(250)]
  });
  assert.equal(result.success, true);
  assert.equal(result.pendingJobs, 4);
  assert.equal(result.failedChecks.length, 2);
  assert.ok(result.failedChecks[1].length <= 180);
  assert.equal(result.lastRunUrl, "https://github.com/polycarbindustries-ops/ai-3d-forg/actions/runs/123");
  assert.equal(JSON.stringify(result).includes("TOKEN_VALUE"), false);
});

test("sprint relay clamps invalid pending job counts", () => {
  const result = recordSprintRelayHeartbeat({ pendingJobs: 999999, runUrl: "javascript:alert(1)" });
  assert.equal(result.pendingJobs, 1000);
  assert.equal(result.lastRunUrl, null);
  assert.equal(getSprintRelayStatus().lastRunAt, result.lastRunAt);
});

test("cloud handoff heartbeat stores only bounded status metadata", () => {
  const result = recordSprintRelayHeartbeat({
    pendingJobs: 4,
    runUrl: "https://github.com/polycarbindustries-ops/ai-3d-forg/actions/runs/123",
    cloudHandoff: {
      workflow: "TITAN 3D 12-hour Autonomous Sprint Runner",
      runNumber: 123,
      cycle: 7,
      status: "success",
      runUrl: "https://github.com/polycarbindustries-ops/ai-3d-forg/actions/runs/123",
      token: "must-not-be-retained"
    }
  });
  assert.equal(result.cloudHandoff.status, "success");
  assert.equal(result.cloudHandoff.runNumber, 123);
  assert.equal(Object.hasOwn(result.cloudHandoff, "token"), false);
  assert.equal(result.cloudHandoff.cycle, 7);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateAutoMergeEligibility,
  getProtectedPathReason,
  isAutoCodeBranch
} from "../../scripts/auto-merge-safe-prs.mjs";

test("auto-merge accepts only a correctly named auto-code branch", () => {
  assert.equal(isAutoCodeBranch("auto-code/jungle-pawn-tests"), true);
  assert.equal(isAutoCodeBranch("feature/jungle-pawn-tests"), false);
  assert.equal(isAutoCodeBranch("auto-code/main"), true);
  assert.equal(isAutoCodeBranch("auto-code/../main"), false);
});

test("protected GitHub, Sprint Bot, security, dependency and Render paths are blocked", () => {
  for (const file of [
    ".github/workflows/ci.yml",
    "server/sprintBot.js",
    "server/auth/session.js",
    "src/security/policy.js",
    "package.json",
    "package-lock.json",
    "render.yaml"
  ]) {
    assert.ok(getProtectedPathReason(file), `${file} should be blocked`);
  }
});

test("ordinary test and roadmap files are not protected", () => {
  assert.equal(getProtectedPathReason("tests/unit/jungleLudoPawns.test.js"), null);
  assert.equal(getProtectedPathReason("tasks/jungle-ludo-roadmap-100.json"), null);
});

test("eligibility requires approved branch and non-empty safe changed files", () => {
  assert.equal(evaluateAutoMergeEligibility({
    headRef: "feature/not-approved",
    changedFiles: ["tests/unit/example.test.js"]
  }).eligible, false);
  assert.equal(evaluateAutoMergeEligibility({
    headRef: "auto-code/safe-task",
    changedFiles: []
  }).eligible, false);
  assert.equal(evaluateAutoMergeEligibility({
    headRef: "auto-code/safe-task",
    changedFiles: ["tests/unit/example.test.js", "tasks/queue.json"]
  }).eligible, true);
  assert.equal(evaluateAutoMergeEligibility({
    headRef: "auto-code/safe-task",
    changedFiles: ["tests/unit/example.test.js", "server/sprintBot.js"]
  }).eligible, false);
});

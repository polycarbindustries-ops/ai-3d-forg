import test from "node:test";
import assert from "node:assert/strict";
import { evaluateSecurityReadiness, REQUIRED_SECURITY_CONTROLS } from "../../server/security/securityReadinessMatrix.js";

const now = 1_800_000_000_000;
function completeEvidence(status = "pass", verifiedAt = now) {
  return REQUIRED_SECURITY_CONTROLS.map(control => ({
    control, status, verifiedAt, reference: `audit://${control}`, scope: "draft-branch test evidence"
  }));
}

test("release readiness requires fresh passing evidence for every mandatory control", () => {
  const result = evaluateSecurityReadiness({ evidence: completeEvidence(), now });
  assert.equal(result.ready, true);
  assert.equal(result.decision, "release-evidence-complete");
  assert.equal(result.requiredCount, REQUIRED_SECURITY_CONTROLS.length);
  assert.equal(result.productionDeploymentAuthorized, false);
});

test("missing, failed and not-run controls block release without waivers", () => {
  const evidence = completeEvidence();
  evidence.pop();
  evidence[0] = { ...evidence[0], status: "fail" };
  evidence[1] = { ...evidence[1], status: "not_run" };
  const result = evaluateSecurityReadiness({ evidence, now });
  assert.equal(result.ready, false);
  assert.equal(result.decision, "release-blocked");
  assert.equal(result.missing.length, 1);
  assert.equal(result.failed.length, 2);
  assert.equal(result.automaticWaiversAllowed, false);
});

test("stale evidence blocks release", () => {
  const evidence = completeEvidence("pass", now - 91 * 24 * 60 * 60 * 1000);
  const result = evaluateSecurityReadiness({ evidence, now });
  assert.equal(result.ready, false);
  assert.equal(result.stale.length, REQUIRED_SECURITY_CONTROLS.length);
});

test("rejects unknown, duplicate, future-dated or unreferenced evidence", () => {
  const base = completeEvidence();
  assert.throws(() => evaluateSecurityReadiness({ evidence: [...base, { ...base[0], control: "unknown_control" }], now }), /unknown or malformed/);
  assert.throws(() => evaluateSecurityReadiness({ evidence: [...base, base[0]], now }), /Duplicate/);
  const future = completeEvidence(); future[0].verifiedAt = now + 1;
  assert.throws(() => evaluateSecurityReadiness({ evidence: future, now }), /future/);
  const noRef = completeEvidence(); noRef[0].reference = "";
  assert.throws(() => evaluateSecurityReadiness({ evidence: noRef, now }), /reference/);
});

test("requires a bounded evidence list and freshness policy", () => {
  assert.throws(() => evaluateSecurityReadiness({ evidence: null, now }), /evidence list/);
  assert.throws(() => evaluateSecurityReadiness({ evidence: [], now, maxAgeDays: 0 }), /freshness window/);
});

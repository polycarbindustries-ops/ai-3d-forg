import test from "node:test";
import assert from "node:assert/strict";
import { getResearchSourcePolicy, listResearchSourceFamilies } from "../../server/security/researchSourceCatalog.js";

test("catalog includes multiple independent research and market source families", () => {
  const families = listResearchSourceFamilies();
  assert.ok(families.length >= 10);
  assert.ok(families.some(item => item.id === "scholarly-metadata"));
  assert.ok(families.some(item => item.id === "government-open-data"));
  assert.ok(families.some(item => item.id === "public-app-listings"));
  assert.ok(families.some(item => item.id === "public-user-feedback"));
});

test("all catalog entries remain disabled until source-specific rights review", () => {
  for (const item of listResearchSourceFamilies()) {
    assert.equal(item.enabled, false);
    assert.equal(item.licenseVerified, false);
    assert.equal(item.termsVerified, false);
    assert.equal(item.requiresHumanReview, true);
    assert.equal(item.trainingEligible, false);
  }
});

test("research policy forbids private and circumvention-based collection", () => {
  const policy = getResearchSourcePolicy();
  assert.equal(policy.automaticActivation, false);
  assert.equal(policy.automaticTraining, false);
  assert.ok(policy.forbiddenCollections.includes("private messages"));
  assert.ok(policy.forbiddenCollections.includes("paywalled content"));
  assert.equal(policy.requireProvenance, true);
});

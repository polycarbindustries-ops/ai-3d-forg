import test from "node:test";
import assert from "node:assert/strict";
import { validateLearningProvenance, evaluateLearningCandidate } from "../../www/js/learningProvenance.js";

const validRecord = overrides => ({
  sourceId: "source-001",
  sourceType: "public_source",
  sourceUrl: "https://docs.example.org/3d/workflows",
  collectedAt: "2026-12-26T12:00:00.000Z",
  license: "cc_by",
  rightsEvidence: "License statement captured at source",
  contentHash: "a".repeat(64),
  mediaType: "text/plain",
  byteLength: 4096,
  malwareScan: "clean",
  privacyReview: "passed",
  promptInjectionReview: "passed",
  ...overrides
});

test("accepts public HTTPS source only on an explicit domain allowlist", () => {
  const result = validateLearningProvenance(validRecord(), { allowedDomains: ["example.org"] });
  assert.equal(result.accepted, true);
  assert.equal(result.trainingEligible, false);
  assert.equal(result.requiresHumanReview, true);
});

test("rejects unlisted domains, non-HTTPS URLs, and embedded URL credentials", () => {
  assert.equal(validateLearningProvenance(validRecord(), { allowedDomains: ["trusted.test"] }).reason, "source_domain_not_allowlisted");
  assert.equal(validateLearningProvenance(validRecord({ sourceUrl: "http://docs.example.org/x" }), { allowedDomains: ["example.org"] }).reason, "https_required");
  assert.equal(validateLearningProvenance(validRecord({ sourceUrl: "https://user:pass@docs.example.org/x" }), { allowedDomains: ["example.org"] }).reason, "url_credentials_prohibited");
});

test("requires consent reference for user-provided workspace data", () => {
  assert.equal(validateLearningProvenance(validRecord({ sourceType: "user_selected_upload", sourceUrl: undefined }), {}).reason, "missing_consent_reference");
  assert.equal(validateLearningProvenance(validRecord({ sourceType: "user_selected_workspace_export", consentId: "consent-1" })).accepted, true);
});

test("rejects unknown license or missing rights evidence", () => {
  assert.equal(validateLearningProvenance(validRecord({ license: "unknown" }), { allowedDomains: ["example.org"] }).reason, "license_not_approved");
  assert.equal(validateLearningProvenance(validRecord({ rightsEvidence: "" }), { allowedDomains: ["example.org"] }).reason, "missing_rights_evidence");
});

test("rejects unsafe, unreviewed, oversized, or unsupported content", () => {
  const cases = [
    [{ malwareScan: "pending" }, "malware_scan_not_clean"],
    [{ privacyReview: "pending" }, "privacy_review_not_passed"],
    [{ promptInjectionReview: "pending" }, "content_safety_review_not_passed"],
    [{ byteLength: 0 }, "content_size_out_of_bounds"],
    [{ byteLength: 26 * 1024 * 1024 }, "content_size_out_of_bounds"],
    [{ mediaType: "application/octet-stream" }, "unsupported_media_type"],
    [{ contentHash: "not-a-hash" }, "invalid_content_hash"]
  ];
  for (const [overrides, reason] of cases) {
    assert.equal(validateLearningProvenance(validRecord(overrides), { allowedDomains: ["example.org"] }).reason, reason);
  }
});

test("rejects malformed provenance and invalid source timestamps", () => {
  assert.equal(validateLearningProvenance(null).reason, "missing_provenance");
  assert.equal(validateLearningProvenance(validRecord({ collectedAt: "not-a-date" }), { allowedDomains: ["example.org"] }).reason, "invalid_collection_timestamp");
});

test("candidate evaluation blocks duplicates and incomplete quality checks", () => {
  const candidate = { provenance: validRecord(), summary: "Useful 3D topology workflow", qualityChecks: [{ status: "passed" }] };
  const opts = { allowedDomains: ["example.org"] };
  assert.equal(evaluateLearningCandidate(candidate, { ...opts, knownHashes: new Set(["a".repeat(64)]) }).reason, "duplicate_content");
  assert.equal(evaluateLearningCandidate({ ...candidate, qualityChecks: [{ status: "failed" }] }, opts).reason, "quality_check_failed");
  assert.equal(evaluateLearningCandidate({ ...candidate, summary: "" }, opts).reason, "missing_candidate_summary");
});

test("approved candidates still enter human review and are not automatically trained", () => {
  const result = evaluateLearningCandidate({
    provenance: validRecord(),
    summary: "A verified 3D modeling workflow summary",
    qualityChecks: [{ status: "passed" }, { status: "passed" }]
  }, { allowedDomains: ["example.org"] });
  assert.equal(result.accepted, true);
  assert.equal(result.requiresHumanReview, true);
  assert.equal(result.trainingEligible, false);
});

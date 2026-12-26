import test from "node:test";
import assert from "node:assert/strict";
import {
  createLearningConsent,
  authorizeLearningContribution,
  revokeLearningConsent,
  getLearningConsentSummary
} from "../../www/js/learningConsent.js";

const now = Date.parse("2026-12-26T12:00:00.000Z");
const baseConsent = () => createLearningConsent({
  consentId: "consent-001",
  subjectId: "user-pseudonymous-001",
  purpose: "model_improvement",
  scopes: ["selected_files", "workflow_metadata"],
  sourceTypes: ["user_selected_upload", "user_selected_workspace_export"],
  grantedAt: "2026-12-26T11:00:00.000Z",
  expiresAt: "2027-01-26T12:00:00.000Z",
  noticeVersion: "learning-notice-v1"
}, now);

const contribution = overrides => ({
  consentId: "consent-001",
  subjectId: "user-pseudonymous-001",
  purpose: "model_improvement",
  scope: "selected_files",
  sourceType: "user_selected_upload",
  userSelected: true,
  licenseStatus: "permitted",
  containsSecrets: false,
  containsSensitivePersonalData: false,
  containsPrivateMessages: false,
  retentionDays: 30,
  ...overrides
});

test("creates narrow, expiring consent with deduplicated scopes", () => {
  const consent = createLearningConsent({
    consentId: "c1", subjectId: "s1", purpose: "research",
    scopes: ["selected_files", "selected_files"],
    sourceTypes: ["user_selected_upload"],
    grantedAt: "2026-12-26T11:00:00.000Z",
    expiresAt: "2027-01-01T00:00:00.000Z",
    noticeVersion: "v1"
  }, now);
  assert.deepEqual(consent.scopes, ["selected_files"]);
  assert.equal(consent.status, "active");
  assert.ok(Object.isFrozen(consent));
});

test("rejects broad, unknown, empty, or already-expired consent", () => {
  assert.throws(() => createLearningConsent({}, now), /Consent details/);
  assert.throws(() => createLearningConsent({
    consentId: "c", subjectId: "s", purpose: "anything",
    scopes: ["all_device_data"], sourceTypes: ["all_devices"],
    grantedAt: "2026-12-26T11:00:00Z", expiresAt: "2027-01-01T00:00:00Z", noticeVersion: "v1"
  }, now), /purpose/);
  assert.throws(() => createLearningConsent({
    consentId: "c", subjectId: "s", purpose: "research",
    scopes: [], sourceTypes: ["public_source"],
    grantedAt: "2026-12-26T11:00:00Z", expiresAt: "2027-01-01T00:00:00Z", noticeVersion: "v1"
  }, now), /scopes/);
});

test("allows only user-selected, permitted contributions within granted purpose and scope", () => {
  const result = authorizeLearningContribution(baseConsent(), contribution(), { now });
  assert.equal(result.allowed, true);
  assert.equal(result.requiresReview, true);
});

test("denies missing consent, revoked consent, and expired consent", () => {
  const consent = baseConsent();
  assert.equal(authorizeLearningContribution(null, contribution(), { now }).reason, "no_active_consent");
  assert.equal(authorizeLearningContribution(consent, contribution(), {
    now, revokedConsentIds: new Set(["consent-001"])
  }).reason, "consent_revoked");
  assert.equal(authorizeLearningContribution(consent, contribution(), {
    now: Date.parse("2027-02-01T00:00:00Z")
  }).reason, "consent_expired");
});

test("denies purpose, subject, scope, source, or selection mismatch", () => {
  const consent = baseConsent();
  assert.equal(authorizeLearningContribution(consent, contribution({ purpose: "research" }), { now }).reason, "purpose_mismatch");
  assert.equal(authorizeLearningContribution(consent, contribution({ subjectId: "someone-else" }), { now }).reason, "subject_mismatch");
  assert.equal(authorizeLearningContribution(consent, contribution({ scope: "anonymized_usage_metrics" }), { now }).reason, "scope_not_granted");
  assert.equal(authorizeLearningContribution(consent, contribution({ sourceType: "public_source" }), { now }).reason, "source_not_granted");
  assert.equal(authorizeLearningContribution(consent, contribution({ userSelected: false }), { now }).reason, "source_not_explicitly_selected");
});

test("denies unverified rights, secrets, sensitive personal data, and private messages", () => {
  const consent = baseConsent();
  for (const override of [
    { licenseStatus: "unknown" },
    { containsSecrets: true },
    { containsSensitivePersonalData: true },
    { containsPrivateMessages: true }
  ]) {
    assert.equal(authorizeLearningContribution(consent, contribution(override), { now }).allowed, false);
  }
});

test("revocation is explicit and summary immediately reflects revoked status", () => {
  const revoked = revokeLearningConsent(baseConsent(), "2026-12-26T12:01:00.000Z");
  assert.equal(revoked.status, "revoked");
  assert.equal(getLearningConsentSummary(revoked, new Set(), now).active, false);
  assert.equal(getLearningConsentSummary(baseConsent(), new Set(["consent-001"]), now).status, "revoked");
});

test("rejects retention periods outside the bounded policy", () => {
  assert.equal(authorizeLearningContribution(baseConsent(), contribution({ retentionDays: 0 }), { now }).reason, "retention_period_out_of_range");
  assert.equal(authorizeLearningContribution(baseConsent(), contribution({ retentionDays: 366 }), { now }).reason, "retention_period_out_of_range");
});

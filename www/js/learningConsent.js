const ALLOWED_PURPOSES = new Set([
  "model_improvement",
  "product_personalization",
  "bug_diagnostics",
  "research"
]);

const ALLOWED_SCOPES = new Set([
  "selected_files",
  "selected_project_assets",
  "workflow_metadata",
  "anonymized_usage_metrics",
  "explicit_feedback"
]);

const ALLOWED_SOURCES = new Set([
  "user_selected_upload",
  "user_selected_workspace_export",
  "public_source"
]);

function isValidDate(value) {
  return Number.isFinite(Date.parse(value));
}

export function createLearningConsent(input, now = Date.now()) {
  if (!input || typeof input !== "object") throw new TypeError("Consent details are required.");
  const { consentId, subjectId, purpose, scopes, sourceTypes, grantedAt, expiresAt, noticeVersion } = input;
  if (typeof consentId !== "string" || !consentId.trim()) throw new Error("A consent ID is required.");
  if (typeof subjectId !== "string" || !subjectId.trim()) throw new Error("A subject ID is required.");
  if (!ALLOWED_PURPOSES.has(purpose)) throw new Error("The learning purpose is not supported.");
  if (!Array.isArray(scopes) || scopes.length === 0 || scopes.some(scope => !ALLOWED_SCOPES.has(scope))) {
    throw new Error("Choose one or more supported, specific data scopes.");
  }
  if (!Array.isArray(sourceTypes) || sourceTypes.length === 0 || sourceTypes.some(source => !ALLOWED_SOURCES.has(source))) {
    throw new Error("Only explicitly selected or public sources are supported.");
  }
  if (!isValidDate(grantedAt) || !isValidDate(expiresAt)) throw new Error("Valid consent dates are required.");
  if (Date.parse(grantedAt) > now || Date.parse(expiresAt) <= now || Date.parse(expiresAt) <= Date.parse(grantedAt)) {
    throw new Error("Consent must be current and have a future expiry.");
  }
  if (typeof noticeVersion !== "string" || !noticeVersion.trim()) throw new Error("The consent notice version is required.");

  return Object.freeze({
    consentId: consentId.trim(),
    subjectId: subjectId.trim(),
    purpose,
    scopes: Object.freeze([...new Set(scopes)]),
    sourceTypes: Object.freeze([...new Set(sourceTypes)]),
    grantedAt: new Date(grantedAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
    noticeVersion: noticeVersion.trim(),
    status: "active"
  });
}

export function authorizeLearningContribution(consent, contribution, options = {}) {
  const now = options.now ?? Date.now();
  const revokedConsentIds = options.revokedConsentIds ?? new Set();

  const deny = reason => ({ allowed: false, reason });
  if (!consent || consent.status !== "active") return deny("no_active_consent");
  if (revokedConsentIds.has(consent.consentId)) return deny("consent_revoked");
  if (!Number.isFinite(Date.parse(consent.expiresAt)) || Date.parse(consent.expiresAt) <= now) {
    return deny("consent_expired");
  }
  if (!contribution || typeof contribution !== "object") return deny("missing_contribution_metadata");
  if (contribution.consentId !== consent.consentId) return deny("consent_id_mismatch");
  if (contribution.subjectId !== consent.subjectId) return deny("subject_mismatch");
  if (contribution.purpose !== consent.purpose) return deny("purpose_mismatch");
  if (!consent.scopes.includes(contribution.scope)) return deny("scope_not_granted");
  if (!consent.sourceTypes.includes(contribution.sourceType)) return deny("source_not_granted");
  if (!ALLOWED_SCOPES.has(contribution.scope) || !ALLOWED_SOURCES.has(contribution.sourceType)) {
    return deny("unsupported_source_or_scope");
  }
  if (contribution.userSelected !== true && contribution.sourceType !== "public_source") {
    return deny("source_not_explicitly_selected");
  }
  if (contribution.licenseStatus !== "permitted") return deny("license_or_rights_not_verified");
  if (contribution.containsSecrets === true) return deny("secrets_prohibited");
  if (contribution.containsSensitivePersonalData === true) return deny("sensitive_personal_data_prohibited");
  if (contribution.containsPrivateMessages === true) return deny("private_messages_prohibited");
  if (contribution.retentionDays !== undefined &&
      (!Number.isInteger(contribution.retentionDays) || contribution.retentionDays < 1 || contribution.retentionDays > 365)) {
    return deny("retention_period_out_of_range");
  }

  return {
    allowed: true,
    consentId: consent.consentId,
    purpose: consent.purpose,
    scope: contribution.scope,
    sourceType: contribution.sourceType,
    requiresReview: true,
    note: "Authorized for intake review only; not permission for automatic model training or production changes."
  };
}

export function revokeLearningConsent(consent, revokedAt = new Date().toISOString()) {
  if (!consent || typeof consent.consentId !== "string") throw new TypeError("A valid consent record is required.");
  if (!isValidDate(revokedAt)) throw new Error("A valid revocation timestamp is required.");
  return Object.freeze({ ...consent, status: "revoked", revokedAt: new Date(revokedAt).toISOString() });
}

export function getLearningConsentSummary(consent, revokedConsentIds = new Set(), now = Date.now()) {
  if (!consent) return { status: "not_granted", active: false };
  const revoked = consent.status === "revoked" || revokedConsentIds.has(consent.consentId);
  const expired = !isValidDate(consent.expiresAt) || Date.parse(consent.expiresAt) <= now;
  return {
    status: revoked ? "revoked" : expired ? "expired" : consent.status,
    active: !revoked && !expired && consent.status === "active",
    purpose: consent.purpose,
    scopes: [...(consent.scopes ?? [])],
    expiresAt: consent.expiresAt
  };
}

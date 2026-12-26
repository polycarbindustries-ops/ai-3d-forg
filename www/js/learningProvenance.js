const ALLOWED_LICENSES = new Set(["public_domain", "cc0", "cc_by", "cc_by_sa", "user_owned", "explicit_permission"]);
const ALLOWED_MEDIA_TYPES = new Set(["text/plain", "application/pdf", "model/gltf-binary", "model/gltf+json", "image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 25 * 1024 * 1024;

function reject(reason, details = {}) {
  return { accepted: false, reason, ...details };
}

export function validateLearningProvenance(record, options = {}) {
  if (!record || typeof record !== "object") return reject("missing_provenance");
  const {
    sourceId, sourceType, sourceUrl, collectedAt, license, rightsEvidence,
    consentId, contentHash, mediaType, byteLength, malwareScan,
    privacyReview, promptInjectionReview
  } = record;

  if (typeof sourceId !== "string" || !sourceId.trim()) return reject("missing_source_id");
  if (!["public_source", "user_selected_upload", "user_selected_workspace_export"].includes(sourceType)) {
    return reject("unsupported_source_type");
  }
  if (sourceType === "public_source") {
    let parsed;
    try { parsed = new URL(sourceUrl); } catch { return reject("invalid_source_url"); }
    if (parsed.protocol !== "https:") return reject("https_required");
    if (parsed.username || parsed.password) return reject("url_credentials_prohibited");
    const allowedDomains = options.allowedDomains ?? [];
    const host = parsed.hostname.toLowerCase();
    if (!allowedDomains.some(domain => host === domain || host.endsWith("." + domain))) {
      return reject("source_domain_not_allowlisted");
    }
  } else if (typeof consentId !== "string" || !consentId.trim()) {
    return reject("missing_consent_reference");
  }

  if (!ALLOWED_LICENSES.has(license)) return reject("license_not_approved");
  if (typeof rightsEvidence !== "string" || !rightsEvidence.trim()) return reject("missing_rights_evidence");
  if (!Number.isFinite(Date.parse(collectedAt))) return reject("invalid_collection_timestamp");
  if (typeof contentHash !== "string" || !/^[a-f0-9]{64}$/i.test(contentHash)) return reject("invalid_content_hash");
  if (!ALLOWED_MEDIA_TYPES.has(mediaType)) return reject("unsupported_media_type");
  if (!Number.isSafeInteger(byteLength) || byteLength < 1 || byteLength > MAX_BYTES) return reject("content_size_out_of_bounds");
  if (malwareScan !== "clean") return reject("malware_scan_not_clean");
  if (privacyReview !== "passed") return reject("privacy_review_not_passed");
  if (promptInjectionReview !== "passed") return reject("content_safety_review_not_passed");

  return {
    accepted: true,
    sourceId: sourceId.trim(),
    sourceType,
    license,
    contentHash: contentHash.toLowerCase(),
    collectedAt: new Date(collectedAt).toISOString(),
    requiresHumanReview: true,
    trainingEligible: false,
    note: "Provenance validated for review queue only; not approved for model training."
  };
}

export function evaluateLearningCandidate(candidate, options = {}) {
  const provenance = validateLearningProvenance(candidate?.provenance, options);
  if (!provenance.accepted) return reject("provenance_rejected", { provenanceReason: provenance.reason });

  const hash = provenance.contentHash;
  const knownHashes = options.knownHashes ?? new Set();
  if (knownHashes.has(hash)) return reject("duplicate_content");
  if (!candidate || typeof candidate !== "object" || typeof candidate.summary !== "string" || !candidate.summary.trim()) {
    return reject("missing_candidate_summary");
  }
  if (candidate.summary.length > 4000) return reject("candidate_summary_too_long");
  if (candidate.qualityChecks !== undefined && !Array.isArray(candidate.qualityChecks)) {
    return reject("invalid_quality_checks");
  }
  const checks = candidate.qualityChecks ?? [];
  if (checks.some(check => !check || check.status !== "passed")) return reject("quality_check_failed");

  return {
    accepted: true,
    sourceId: provenance.sourceId,
    contentHash: hash,
    qualityCheckCount: checks.length,
    requiresHumanReview: true,
    trainingEligible: false,
    provenance
  };
}

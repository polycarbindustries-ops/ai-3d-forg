export const REQUIRED_SECURITY_CONTROLS = Object.freeze([
  "owner_authentication", "exact_scope_authorization", "durable_token_revocation",
  "distributed_execution_leases", "emergency_stop", "distributed_rate_limits",
  "provider_download_ssrf_guard", "upload_content_scanning", "audit_persistence",
  "plugin_signature_verification", "plugin_isolation_enforcement", "egress_gateway",
  "secret_management", "dependency_sbom", "static_analysis", "dynamic_security_testing",
  "authorized_penetration_test", "backup_restore_drill", "incident_response_exercise",
  "privacy_retention_controls", "staging_smoke_test", "rollback_rehearsal"
]);

const STATUSES = new Set(["pass", "fail", "not_run"]);
function object(v) { return v !== null && typeof v === "object" && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null); }

export function evaluateSecurityReadiness({ evidence, now = Date.now(), maxAgeDays = 90 } = {}) {
  if (!Array.isArray(evidence) || !Number.isSafeInteger(now) || now <= 0 || !Number.isSafeInteger(maxAgeDays) || maxAgeDays < 1 || maxAgeDays > 365) {
    throw new TypeError("A bounded evidence list, valid timestamp and freshness window are required.");
  }
  const byControl = new Map();
  for (const item of evidence) {
    if (!object(item) || typeof item.control !== "string" || !REQUIRED_SECURITY_CONTROLS.includes(item.control)) throw new TypeError("Evidence contains an unknown or malformed security control.");
    if (byControl.has(item.control)) throw new TypeError("Duplicate security evidence is not allowed.");
    if (!STATUSES.has(item.status)) throw new TypeError("Security evidence status is invalid.");
    if (!Number.isSafeInteger(item.verifiedAt) || item.verifiedAt <= 0 || item.verifiedAt > now) throw new TypeError("Evidence timestamp is invalid or in the future.");
    if (typeof item.reference !== "string" || !item.reference.trim() || item.reference.length > 512) throw new TypeError("Evidence reference is required.");
    if (typeof item.scope !== "string" || !item.scope.trim() || item.scope.length > 240) throw new TypeError("Evidence scope is required.");
    byControl.set(item.control, item);
  }
  const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
  const missing = [];
  const failed = [];
  const stale = [];
  for (const control of REQUIRED_SECURITY_CONTROLS) {
    const item = byControl.get(control);
    if (!item) { missing.push(control); continue; }
    if (item.status === "fail" || item.status === "not_run") failed.push({ control, status: item.status, reference: item.reference });
    if (now - item.verifiedAt > maxAgeMs) stale.push({ control, verifiedAt: item.verifiedAt });
  }
  const ready = missing.length === 0 && failed.length === 0 && stale.length === 0;
  return Object.freeze({
    ready,
    decision: ready ? "release-evidence-complete" : "release-blocked",
    requiredCount: REQUIRED_SECURITY_CONTROLS.length,
    suppliedCount: byControl.size,
    missing: Object.freeze(missing),
    failed: Object.freeze(failed),
    stale: Object.freeze(stale),
    automaticWaiversAllowed: false,
    productionDeploymentAuthorized: false
  });
}

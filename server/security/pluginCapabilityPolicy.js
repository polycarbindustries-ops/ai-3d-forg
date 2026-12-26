import net from "node:net";

const ID = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
const SHA256 = /^[a-f0-9]{64}$/;
const SCOPE = /^[a-z][a-z0-9.-]{1,63}:(read|write|execute|invoke)$/;
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_SCOPES = 24;
const MAX_HOSTS = 20;
const FORBIDDEN_KEYS = new Set(["code", "script", "command", "entrypoint", "runtime", "executable", "installHook"]);

function plainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function boundedText(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError(`${label} must be a non-empty string up to ${max} characters.`);
  return value.trim();
}
function approvedHost(value) {
  if (typeof value !== "string" || value.length > 253 || value !== value.toLowerCase()) return false;
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)) return false;
  if (value === "localhost" || value.endsWith(".localhost") || value.endsWith(".local")) return false;
  return true;
}
function rejectExecutableFields(value, depth = 0) {
  if (depth > 8) throw new TypeError("Plugin manifest nesting is too deep.");
  if (Array.isArray(value)) {
    for (const item of value) rejectExecutableFields(item, depth + 1);
  } else if (plainObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key)) throw new TypeError("Executable plugin payloads are not accepted by the metadata registry.");
      rejectExecutableFields(item, depth + 1);
    }
  }
}

export function validatePluginManifest(input) {
  const serialized = JSON.stringify(input);
  if (!serialized || Buffer.byteLength(serialized, "utf8") > MAX_MANIFEST_BYTES) throw new TypeError("Plugin manifest exceeds the 64 KiB limit.");
  if (!plainObject(input)) throw new TypeError("Plugin manifest must be a plain object.");
  rejectExecutableFields(input);
  const allowedKeys = new Set(["schemaVersion", "pluginId", "version", "name", "description", "publisher", "source", "license", "contentSha256", "signature", "dependencies", "requestedCapabilities", "egressHosts", "quotas"]);
  for (const key of Object.keys(input)) if (!allowedKeys.has(key)) throw new TypeError(`Unknown plugin manifest field: ${key}.`);
  if (input.schemaVersion !== 1) throw new TypeError("Unsupported plugin manifest schema version.");
  const pluginId = boundedText(input.pluginId, 64, "pluginId");
  const version = boundedText(input.version, 40, "version");
  if (!ID.test(pluginId) || !VERSION.test(version)) throw new TypeError("Plugin ID or semantic version is invalid.");
  const name = boundedText(input.name, 100, "name");
  const description = boundedText(input.description, 1000, "description");
  if (!plainObject(input.publisher)) throw new TypeError("Publisher metadata is required.");
  const publisher = {
    id: boundedText(input.publisher.id, 64, "publisher.id"),
    name: boundedText(input.publisher.name, 100, "publisher.name"),
    verified: false
  };
  if (!plainObject(input.source)) throw new TypeError("Source provenance is required.");
  let sourceUrl;
  try { sourceUrl = new URL(boundedText(input.source.url, 2048, "source.url")); } catch { throw new TypeError("Source URL is invalid."); }
  if (sourceUrl.protocol !== "https:" || sourceUrl.username || sourceUrl.password || sourceUrl.port || net.isIP(sourceUrl.hostname) || sourceUrl.hostname === "localhost" || sourceUrl.hostname.endsWith(".localhost") || sourceUrl.hostname.endsWith(".local")) throw new TypeError("Plugin source must be a public HTTPS hostname without credentials or nonstandard ports.");
  const license = boundedText(input.license, 80, "license");
  const contentSha256 = boundedText(input.contentSha256, 64, "contentSha256");
  if (!SHA256.test(contentSha256)) throw new TypeError("A SHA-256 content digest is required.");
  if (!plainObject(input.signature) || input.signature.algorithm !== "Ed25519") throw new TypeError("An Ed25519 signature descriptor is required.");
  const signature = {
    algorithm: "Ed25519",
    keyId: boundedText(input.signature.keyId, 128, "signature.keyId"),
    value: boundedText(input.signature.value, 1024, "signature.value"),
    status: "unverified"
  };
  if (!Array.isArray(input.dependencies) || input.dependencies.length > 32) throw new TypeError("Dependencies must be a bounded array.");
  const dependencies = input.dependencies.map((item) => {
    if (!plainObject(item)) throw new TypeError("Dependency metadata must be an object.");
    const id = boundedText(item.pluginId, 64, "dependency.pluginId");
    const range = boundedText(item.versionRange, 80, "dependency.versionRange");
    if (!ID.test(id) || !/^[0-9A-Za-z*^~<>=|. -]{1,80}$/.test(range)) throw new TypeError("Dependency declaration is invalid.");
    return Object.freeze({ pluginId: id, versionRange: range });
  });
  if (!Array.isArray(input.requestedCapabilities) || input.requestedCapabilities.length < 1 || input.requestedCapabilities.length > MAX_SCOPES) throw new TypeError("Requested capabilities must contain 1–24 exact scopes.");
  const requestedCapabilities = [...new Set(input.requestedCapabilities.map((scope) => boundedText(scope, 80, "capability scope")))];
  if (requestedCapabilities.some((scope) => !SCOPE.test(scope))) throw new TypeError("Capability scopes must be exact, non-wildcard actions.");
  if (!Array.isArray(input.egressHosts) || input.egressHosts.length > MAX_HOSTS || input.egressHosts.some((host) => !approvedHost(host))) throw new TypeError("Egress hosts must be a bounded list of public DNS hostnames.");
  const egressHosts = [...new Set(input.egressHosts)];
  if (!plainObject(input.quotas)) throw new TypeError("Plugin quotas are required.");
  const quotas = {
    requestsPerMinute: input.quotas.requestsPerMinute,
    maxBytes: input.quotas.maxBytes,
    maxExecutionMs: input.quotas.maxExecutionMs
  };
  if (!Number.isSafeInteger(quotas.requestsPerMinute) || quotas.requestsPerMinute < 1 || quotas.requestsPerMinute > 600 ||
      !Number.isSafeInteger(quotas.maxBytes) || quotas.maxBytes < 1024 || quotas.maxBytes > 50 * 1024 * 1024 ||
      !Number.isSafeInteger(quotas.maxExecutionMs) || quotas.maxExecutionMs < 100 || quotas.maxExecutionMs > 120000) {
    throw new TypeError("Plugin resource quotas are outside safe bounds.");
  }
  return Object.freeze({
    schemaVersion: 1, pluginId, version, name, description,
    publisher: Object.freeze(publisher),
    source: Object.freeze({ url: sourceUrl.toString(), commit: (() => { const commit = boundedText(input.source.commit, 64, "source.commit"); if (!/^[a-f0-9]{7,64}$/i.test(commit)) throw new TypeError("Source commit must be a hexadecimal Git revision."); return commit; })() }),
    license, contentSha256, signature: Object.freeze(signature),
    dependencies: Object.freeze(dependencies),
    requestedCapabilities: Object.freeze(requestedCapabilities),
    egressHosts: Object.freeze(egressHosts),
    quotas: Object.freeze(quotas),
    executionEnabled: false,
    signatureVerificationRequired: true
  });
}

export function evaluatePluginCapabilityGrant(manifest, grant, now = Date.now()) {
  if (!manifest || manifest.executionEnabled !== false || !Array.isArray(manifest.requestedCapabilities)) {
    return Object.freeze({ allowed: false, reason: "validated-metadata-manifest-required" });
  }
  if (!plainObject(grant)) return Object.freeze({ allowed: false, reason: "explicit-owner-grant-required" });
  if (grant.pluginId !== manifest.pluginId || grant.version !== manifest.version) return Object.freeze({ allowed: false, reason: "grant-manifest-mismatch" });
  if (grant.approvedBy !== "owner" || typeof grant.consentId !== "string" || !grant.consentId.trim()) return Object.freeze({ allowed: false, reason: "owner-consent-required" });
  if (!Number.isSafeInteger(grant.expiresAt) || grant.expiresAt <= now || grant.expiresAt > now + 30 * 24 * 60 * 60 * 1000) return Object.freeze({ allowed: false, reason: "grant-expired-or-excessive" });
  if (!Array.isArray(grant.scopes) || grant.scopes.length === 0 || grant.scopes.some((scope) => !manifest.requestedCapabilities.includes(scope))) return Object.freeze({ allowed: false, reason: "grant-scope-not-requested" });
  if (!Array.isArray(grant.egressHosts) || grant.egressHosts.some((host) => !manifest.egressHosts.includes(host))) return Object.freeze({ allowed: false, reason: "grant-egress-not-requested" });
  return Object.freeze({ allowed: true, reason: "metadata-policy-approved-only", executionEnabled: false, scopes: Object.freeze([...new Set(grant.scopes)]), egressHosts: Object.freeze([...new Set(grant.egressHosts)]) });
}

import net from "node:net";
import { createHash } from "node:crypto";

const SOURCE_ID = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const HASH = /^[a-f0-9]{64}$/;
const CATEGORIES = new Set(["app_store_listing", "public_app_reviews", "public_rankings", "public_product_docs", "public_news", "public_dataset"]);
const LICENSES = new Set(["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "MIT", "Apache-2.0", "ODC-BY-1.0", "public-domain", "provider-terms-reviewed"]);
const FORBIDDEN = new Set(["private_messages", "private_analytics", "account_data", "personal_profiles", "login_required_content", "paywalled_content", "circumvention", "personal_data"]);
function object(v) { return v !== null && typeof v === "object" && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null); }
function text(v, max, name) { if (typeof v !== "string" || !v.trim() || v.length > max) throw new TypeError(`${name} must be a non-empty string up to ${max} characters.`); return v.trim(); }
function publicHttps(value, label) {
  let url; try { url = new URL(text(value, 2048, label)); } catch { throw new TypeError(`${label} must be a valid HTTPS URL.`); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || net.isIP(url.hostname) || url.hostname === "localhost" || url.hostname.endsWith(".local") || url.hostname.endsWith(".localhost")) throw new TypeError(`${label} must use a public HTTPS hostname without credentials.`);
  url.hash = "";
  return url;
}

export function validateMarketSourceConnector(input) {
  const raw = JSON.stringify(input);
  if (!raw || Buffer.byteLength(raw, "utf8") > 48 * 1024) throw new TypeError("Market source connector manifest exceeds 48 KiB.");
  if (!object(input)) throw new TypeError("Market source connector must be an object.");
  const allowed = new Set(["schemaVersion", "sourceId", "provider", "category", "access", "endpoint", "termsUrl", "license", "licenseEvidenceUrl", "dataClasses", "authorization", "quotas", "provenance"]);
  for (const key of Object.keys(input)) if (!allowed.has(key)) throw new TypeError(`Unknown source connector field: ${key}.`);
  if (input.schemaVersion !== 1) throw new TypeError("Unsupported market source schema.");
  const sourceId = text(input.sourceId, 64, "sourceId");
  if (!SOURCE_ID.test(sourceId)) throw new TypeError("Market source ID is invalid.");
  const provider = text(input.provider, 120, "provider");
  if (!CATEGORIES.has(input.category)) throw new TypeError("Unsupported market research category.");
  if (!["official_api", "public_dataset", "public_web"].includes(input.access)) throw new TypeError("Only official APIs, licensed public datasets and reviewed public web sources are supported.");
  const endpoint = publicHttps(input.endpoint, "endpoint");
  const termsUrl = publicHttps(input.termsUrl, "termsUrl");
  const licenseEvidenceUrl = publicHttps(input.licenseEvidenceUrl, "licenseEvidenceUrl");
  if (!LICENSES.has(input.license)) throw new TypeError("A recognized license or reviewed provider-terms class is required.");
  if (!Array.isArray(input.dataClasses) || input.dataClasses.length < 1 || input.dataClasses.some(x => typeof x !== "string" || !CATEGORIES.has(x))) throw new TypeError("Data classes must be explicit public market-research categories.");
  if (input.dataClasses.some(x => FORBIDDEN.has(x))) throw new TypeError("Private or personal data classes are prohibited.");
  if (!object(input.authorization) || !["public", "user_authorized"].includes(input.authorization.mode)) throw new TypeError("Source authorization mode is invalid.");
  if (input.authorization.mode === "user_authorized" && input.authorization.consentRequired !== true) throw new TypeError("User-authorized sources require purpose-specific consent.");
  if (input.authorization.credentialsInManifest !== false) throw new TypeError("Credentials and API secrets must never be stored in source manifests.");
  if (!object(input.quotas) ||
      !Number.isSafeInteger(input.quotas.requestsPerHour) || input.quotas.requestsPerHour < 1 || input.quotas.requestsPerHour > 500 ||
      !Number.isSafeInteger(input.quotas.maxBytes) || input.quotas.maxBytes < 1024 || input.quotas.maxBytes > 10 * 1024 * 1024 ||
      !Number.isSafeInteger(input.quotas.maxRecords) || input.quotas.maxRecords < 1 || input.quotas.maxRecords > 1000) throw new TypeError("Source quotas are outside approved bounds.");
  if (!object(input.provenance) || input.provenance.termsReviewed !== true || input.provenance.licenseReviewed !== true || input.provenance.personalDataMinimized !== true) throw new TypeError("Terms, license and data-minimization review are mandatory.");
  return Object.freeze({
    schemaVersion: 1, sourceId, provider, category: input.category, access: input.access,
    endpoint: endpoint.toString(), termsUrl: termsUrl.toString(), license: input.license,
    licenseEvidenceUrl: licenseEvidenceUrl.toString(),
    dataClasses: Object.freeze([...new Set(input.dataClasses)]),
    authorization: Object.freeze({ mode: input.authorization.mode, consentRequired: input.authorization.mode === "user_authorized", credentialsInManifest: false }),
    quotas: Object.freeze({ ...input.quotas }),
    provenance: Object.freeze({ termsReviewed: true, licenseReviewed: true, personalDataMinimized: true }),
    enabled: false,
    humanReviewRequired: true,
    trainingEligible: false
  });
}

export function authorizeMarketSourceRequest(source, request, now = Date.now()) {
  if (!source || source.enabled !== false || source.trainingEligible !== false) return Object.freeze({ allowed: false, reason: "validated-disabled-source-required" });
  if (!object(request)) return Object.freeze({ allowed: false, reason: "request-metadata-required" });
  if (source.authorization.mode === "user_authorized") {
    const consent = request.consent;
    if (!object(consent) || consent.sourceId !== source.sourceId || consent.revoked === true || consent.purpose !== "market_research" || !Number.isSafeInteger(consent.expiresAt) || consent.expiresAt <= now) return Object.freeze({ allowed: false, reason: "valid-purpose-specific-consent-required" });
  }
  if (request.category !== source.category) return Object.freeze({ allowed: false, reason: "source-category-mismatch" });
  if (!Number.isSafeInteger(request.requestsInCurrentHour) || request.requestsInCurrentHour < 0 || request.requestsInCurrentHour >= source.quotas.requestsPerHour) return Object.freeze({ allowed: false, reason: "request-quota-exceeded" });
  if (!Number.isSafeInteger(request.recordCount) || request.recordCount < 1 || request.recordCount > source.quotas.maxRecords) return Object.freeze({ allowed: false, reason: "record-quota-exceeded" });
  if (!Number.isSafeInteger(request.responseBytes) || request.responseBytes < 0 || request.responseBytes > source.quotas.maxBytes) return Object.freeze({ allowed: false, reason: "byte-quota-exceeded" });
  return Object.freeze({ allowed: true, fetchEnabled: false, humanReviewRequired: true, trainingEligible: false, sourceId: source.sourceId, license: source.license });
}

export function createMarketSourceProvenance(source, { retrievedAt, requestId, content } = {}) {
  if (!source || source.enabled !== false || typeof content !== "string" || !content.length || Buffer.byteLength(content, "utf8") > source.quotas.maxBytes) throw new TypeError("Validated source and bounded text content are required.");
  if (!Number.isSafeInteger(retrievedAt) || retrievedAt <= 0) throw new TypeError("retrievedAt must be a positive timestamp.");
  const id = text(requestId, 128, "requestId");
  return Object.freeze({
    sourceId: source.sourceId, provider: source.provider, category: source.category,
    license: source.license, retrievedAt, requestId: id,
    contentSha256: createHash("sha256").update(content, "utf8").digest("hex"),
    humanReviewRequired: true, trainingEligible: false
  });
}

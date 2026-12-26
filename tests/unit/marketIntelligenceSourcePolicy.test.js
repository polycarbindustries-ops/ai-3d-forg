import test from "node:test";
import assert from "node:assert/strict";
import { authorizeMarketSourceRequest, createMarketSourceProvenance, validateMarketSourceConnector } from "../../server/security/marketIntelligenceSourcePolicy.js";

const now = 1_800_000_000_000;
const sourceInput = () => ({
  schemaVersion: 1,
  sourceId: "public.appstore",
  provider: "Example App Store",
  category: "app_store_listing",
  access: "official_api",
  endpoint: "https://api.example-store.com/v1/apps",
  termsUrl: "https://example-store.com/terms",
  license: "provider-terms-reviewed",
  licenseEvidenceUrl: "https://example-store.com/developer/terms",
  dataClasses: ["app_store_listing", "public_app_reviews"],
  authorization: { mode: "public", credentialsInManifest: false },
  quotas: { requestsPerHour: 100, maxBytes: 1048576, maxRecords: 500 },
  provenance: { termsReviewed: true, licenseReviewed: true, personalDataMinimized: true }
});

test("validates public official API connector metadata without enabling fetch", () => {
  const source = validateMarketSourceConnector(sourceInput());
  assert.equal(source.sourceId, "public.appstore");
  assert.equal(source.enabled, false);
  assert.equal(source.humanReviewRequired, true);
  assert.equal(source.trainingEligible, false);
  assert.equal(source.authorization.credentialsInManifest, false);
});

test("rejects private endpoints, unreviewed terms, secrets and unsafe source quotas", () => {
  const local = sourceInput(); local.endpoint = "https://127.0.0.1/internal";
  assert.throws(() => validateMarketSourceConnector(local), /public HTTPS/);
  const terms = sourceInput(); terms.provenance.termsReviewed = false;
  assert.throws(() => validateMarketSourceConnector(terms), /Terms, license/);
  const secret = sourceInput(); secret.authorization.credentialsInManifest = true;
  assert.throws(() => validateMarketSourceConnector(secret), /Credentials and API secrets/);
  const quota = sourceInput(); quota.quotas.requestsPerHour = 10000;
  assert.throws(() => validateMarketSourceConnector(quota), /quotas/);
});

test("rejects private data classes, unsupported categories, unknown fields and bad license", () => {
  const privateData = sourceInput(); privateData.dataClasses = ["personal_profiles"];
  assert.throws(() => validateMarketSourceConnector(privateData), /Data classes/);
  const category = sourceInput(); category.category = "private_analytics";
  assert.throws(() => validateMarketSourceConnector(category), /category/);
  const unknown = sourceInput(); unknown.cookie = "session";
  assert.throws(() => validateMarketSourceConnector(unknown), /Unknown source connector field/);
  const license = sourceInput(); license.license = "unknown";
  assert.throws(() => validateMarketSourceConnector(license), /license/);
});

test("user-authorized sources require purpose-specific consent", () => {
  const input = sourceInput();
  input.authorization = { mode: "user_authorized", consentRequired: true, credentialsInManifest: false };
  const source = validateMarketSourceConnector(input);
  const request = { category: source.category, requestsInCurrentHour: 1, recordCount: 10, responseBytes: 1000 };
  assert.equal(authorizeMarketSourceRequest(source, request, now).reason, "valid-purpose-specific-consent-required");
  const consent = { sourceId: source.sourceId, purpose: "market_research", expiresAt: now + 60000 };
  assert.equal(authorizeMarketSourceRequest(source, { ...request, consent }, now).allowed, true);
  assert.equal(authorizeMarketSourceRequest(source, { ...request, consent: { ...consent, revoked: true } }, now).allowed, false);
});

test("policy checks category and request, record and byte quotas", () => {
  const source = validateMarketSourceConnector(sourceInput());
  const base = { category: source.category, requestsInCurrentHour: 2, recordCount: 20, responseBytes: 4096 };
  const approved = authorizeMarketSourceRequest(source, base, now);
  assert.equal(approved.allowed, true);
  assert.equal(approved.fetchEnabled, false);
  assert.equal(approved.humanReviewRequired, true);
  assert.equal(approved.trainingEligible, false);
  assert.equal(authorizeMarketSourceRequest(source, { ...base, requestsInCurrentHour: 100 }, now).reason, "request-quota-exceeded");
  assert.equal(authorizeMarketSourceRequest(source, { ...base, recordCount: 501 }, now).reason, "record-quota-exceeded");
  assert.equal(authorizeMarketSourceRequest(source, { ...base, responseBytes: 1048577 }, now).reason, "byte-quota-exceeded");
  assert.equal(authorizeMarketSourceRequest(source, { ...base, category: "public_news" }, now).reason, "source-category-mismatch");
});

test("provenance hashes bounded content and always requires human review", () => {
  const source = validateMarketSourceConnector(sourceInput());
  const record = createMarketSourceProvenance(source, { retrievedAt: now, requestId: "req-123", content: "Public app listing summary" });
  assert.equal(record.sourceId, source.sourceId);
  assert.equal(record.contentSha256.length, 64);
  assert.equal(record.humanReviewRequired, true);
  assert.equal(record.trainingEligible, false);
  assert.throws(() => createMarketSourceProvenance(source, { retrievedAt: now, requestId: "req-123", content: "" }), /bounded text/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { validateResearchSource, classifySourceFreshness, createResearchSourceRegistry } from "../../www/js/researchSourceRegistry.js";

const valid = overrides => ({
  id: "src_001",
  url: "https://docs.example.org/research/3d",
  title: "3D workflow documentation",
  license: "cc_by",
  rightsEvidence: "License and attribution terms verified",
  checkedAt: "2026-12-26T10:00:00.000Z",
  ...overrides
});
const options = { allowedDomains: ["example.org"] };

test("accepts a documented HTTPS source on an exact allowlist or subdomain", () => {
  const result = validateResearchSource(valid(), options);
  assert.equal(result.accepted, true);
  assert.equal(result.source.domain, "docs.example.org");
});

test("rejects HTTP, credentials, unusual ports, and unlisted hosts", () => {
  assert.equal(validateResearchSource(valid({ url: "http://docs.example.org/a" }), options).reason, "https_required");
  assert.equal(validateResearchSource(valid({ url: "https://user:pass@docs.example.org/a" }), options).reason, "url_credentials_prohibited");
  assert.equal(validateResearchSource(valid({ url: "https://docs.example.org:8443/a" }), options).reason, "nonstandard_port_prohibited");
  assert.equal(validateResearchSource(valid({ url: "https://example.org.attacker.test/a" }), options).reason, "domain_not_allowlisted");
});

test("rejects local and private network hosts", () => {
  for (const host of ["localhost", "127.0.0.1", "10.1.2.3", "192.168.1.4", "172.20.1.1", "169.254.2.3", "service.internal"]) {
    assert.equal(validateResearchSource(valid({ url: `https://${host}/a` }), { allowedDomains: [host] }).reason, "private_or_local_host_prohibited");
  }
});

test("requires title, approved license, rights evidence, and valid check time", () => {
  assert.equal(validateResearchSource(valid({ title: "" }), options).reason, "invalid_title");
  assert.equal(validateResearchSource(valid({ license: "unknown" }), options).reason, "license_not_approved");
  assert.equal(validateResearchSource(valid({ rightsEvidence: "" }), options).reason, "rights_evidence_required");
  assert.equal(validateResearchSource(valid({ checkedAt: "yesterday-ish" }), options).reason, "invalid_checked_at");
});

test("classifies source freshness and future timestamps", () => {
  const now = Date.parse("2026-12-26T00:00:00.000Z");
  assert.equal(classifySourceFreshness("2026-12-20T00:00:00.000Z", now, 30).status, "fresh");
  assert.equal(classifySourceFreshness("2026-10-01T00:00:00.000Z", now, 30).status, "stale");
  assert.equal(classifySourceFreshness("2026-12-27T00:00:00.000Z", now).status, "future_dated");
  assert.equal(classifySourceFreshness("invalid", now).status, "unknown");
});

test("registry deduplicates IDs and enforces bounded capacity per domain", () => {
  const registry = createResearchSourceRegistry({ ...options, maxSources: 2, maxPerDomain: 1 });
  assert.equal(registry.add(valid()).accepted, true);
  assert.equal(registry.add(valid()).reason, "duplicate_source_id");
  assert.equal(registry.add(valid({ id: "src_002" })).reason, "domain_source_limit_reached");
  assert.equal(registry.add(valid({ id: "src_003", url: "https://other.example.org/a" })).accepted, true);
  assert.equal(registry.add(valid({ id: "src_004", url: "https://third.example.org/a" })).reason, "registry_capacity_reached");
});

test("listed sources remain review-only and never training eligible", () => {
  const registry = createResearchSourceRegistry(options);
  registry.add(valid());
  const [source] = registry.list({ now: Date.parse("2026-12-26T12:00:00.000Z") });
  assert.equal(source.requiresHumanReview, true);
  assert.equal(source.trainingEligible, false);
});

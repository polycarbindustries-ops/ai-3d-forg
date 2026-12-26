import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePluginCapabilityGrant, validatePluginManifest } from "../../server/security/pluginCapabilityPolicy.js";

const now = 1_800_000_000_000;
const manifestInput = () => ({
  schemaVersion: 1,
  pluginId: "example.weather",
  version: "1.2.3",
  name: "Weather Connector",
  description: "Reads public forecast data from an approved endpoint.",
  publisher: { id: "publisher-01", name: "Example Publisher" },
  source: { url: "https://github.com/example/weather-plugin", commit: "a1b2c3d4e5f6" },
  license: "MIT",
  contentSha256: "a".repeat(64),
  signature: { algorithm: "Ed25519", keyId: "publisher-key-01", value: "c2lnbmF0dXJl" },
  dependencies: [{ pluginId: "example.common", versionRange: "^1.0.0" }],
  requestedCapabilities: ["network.fetch:invoke", "weather.read:read"],
  egressHosts: ["api.weather.example"],
  quotas: { requestsPerMinute: 30, maxBytes: 1048576, maxExecutionMs: 10000 }
});

test("validates a signed, versioned plugin manifest as unverified metadata only", () => {
  const manifest = validatePluginManifest(manifestInput());
  assert.equal(manifest.pluginId, "example.weather");
  assert.equal(manifest.publisher.verified, false);
  assert.equal(manifest.signature.status, "unverified");
  assert.equal(manifest.signatureVerificationRequired, true);
  assert.equal(manifest.executionEnabled, false);
});

test("rejects wildcards, invalid scopes, unknown fields and executable payloads", () => {
  const wildcard = manifestInput(); wildcard.requestedCapabilities = ["*"];
  assert.throws(() => validatePluginManifest(wildcard), /exact, non-wildcard/);
  const unknown = manifestInput(); unknown.extra = true;
  assert.throws(() => validatePluginManifest(unknown), /Unknown plugin manifest field/);
  const code = manifestInput(); code.code = "run this";
  assert.throws(() => validatePluginManifest(code), /Executable plugin payloads/);
  const nested = manifestInput(); nested.publisher.command = "node";
  assert.throws(() => validatePluginManifest(nested), /Executable plugin payloads/);
});

test("rejects unsafe source URLs, private egress hosts and unsafe resource quotas", () => {
  const source = manifestInput(); source.source.url = "http://example.com/plugin";
  assert.throws(() => validatePluginManifest(source), /HTTPS/);
  const localSource = manifestInput(); localSource.source.url = "https://127.0.0.1/plugin";
  assert.throws(() => validatePluginManifest(localSource), /public HTTPS hostname/);
  const badCommit = manifestInput(); badCommit.source.commit = "not-a-hash";
  assert.throws(() => validatePluginManifest(badCommit), /hexadecimal Git revision/);
  const egress = manifestInput(); egress.egressHosts = ["localhost"];
  assert.throws(() => validatePluginManifest(egress), /Egress hosts/);
  const quota = manifestInput(); quota.quotas.maxExecutionMs = 999999;
  assert.throws(() => validatePluginManifest(quota), /resource quotas/);
  const badSig = manifestInput(); badSig.signature.algorithm = "RSA";
  assert.throws(() => validatePluginManifest(badSig), /Ed25519/);
});

test("rejects malformed IDs, dependencies, oversized and unsupported manifests", () => {
  const badId = manifestInput(); badId.pluginId = "../evil";
  assert.throws(() => validatePluginManifest(badId), /ID or semantic version/);
  const badDependency = manifestInput(); badDependency.dependencies = [{ pluginId: "*", versionRange: "*" }];
  assert.throws(() => validatePluginManifest(badDependency), /Dependency declaration/);
  const badSchema = manifestInput(); badSchema.schemaVersion = 2;
  assert.throws(() => validatePluginManifest(badSchema), /schema version/);
  const oversized = manifestInput(); oversized.description = "x".repeat(70000);
  assert.throws(() => validatePluginManifest(oversized), /64 KiB/);
});

test("capabilities default deny and grants require exact owner consent, scopes and expiry", () => {
  const manifest = validatePluginManifest(manifestInput());
  assert.deepEqual(evaluatePluginCapabilityGrant(manifest, null, now), { allowed: false, reason: "explicit-owner-grant-required" });
  const grant = {
    pluginId: manifest.pluginId,
    version: manifest.version,
    approvedBy: "owner",
    consentId: "consent-123",
    expiresAt: now + 60_000,
    scopes: ["weather.read:read"],
    egressHosts: ["api.weather.example"]
  };
  const allowed = evaluatePluginCapabilityGrant(manifest, grant, now);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.executionEnabled, false);
  assert.deepEqual(allowed.scopes, ["weather.read:read"]);
  assert.equal(evaluatePluginCapabilityGrant(manifest, { ...grant, scopes: ["*"] }, now).reason, "grant-scope-not-requested");
  assert.equal(evaluatePluginCapabilityGrant(manifest, { ...grant, egressHosts: ["evil.example"] }, now).reason, "grant-egress-not-requested");
  assert.equal(evaluatePluginCapabilityGrant(manifest, { ...grant, expiresAt: now }, now).reason, "grant-expired-or-excessive");
  assert.equal(evaluatePluginCapabilityGrant(manifest, { ...grant, approvedBy: "publisher" }, now).reason, "owner-consent-required");
});

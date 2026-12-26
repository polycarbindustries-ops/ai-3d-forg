import test from "node:test";
import assert from "node:assert/strict";
import { validatePluginManifest } from "../../server/security/pluginCapabilityPolicy.js";
import { validatePluginWorkerProfile } from "../../server/security/pluginWorkerPolicy.js";

function manifest() {
  return validatePluginManifest({
    schemaVersion: 1, pluginId: "example.weather", version: "1.2.3",
    name: "Weather Connector", description: "Public weather API connector.",
    publisher: { id: "publisher-01", name: "Example Publisher" },
    source: { url: "https://github.com/example/weather-plugin", commit: "a1b2c3d4e5f6" },
    license: "MIT", contentSha256: "a".repeat(64),
    signature: { algorithm: "Ed25519", keyId: "key-01", value: "signature" },
    dependencies: [], requestedCapabilities: ["network.fetch:invoke"],
    egressHosts: ["api.weather.example"],
    quotas: { requestsPerMinute: 30, maxBytes: 1048576, maxExecutionMs: 10000 }
  });
}
function profile() {
  return {
    schemaVersion: 1, pluginId: "example.weather", version: "1.2.3",
    isolation: { mode: "microvm", hostProcessAccess: false, hostNetworkNamespace: false, hostIpc: false },
    network: { defaultDeny: true, egressHosts: ["api.weather.example"] },
    filesystem: { rootReadOnly: true, noHostMounts: true, noDockerSocket: true, tempSizeMiB: 16 },
    identity: { nonRoot: true, noNewPrivileges: true, capabilities: "drop-all", seccompProfile: "strict", apparmorRequired: true },
    resources: { cpuMillicores: 500, memoryMiB: 512, pidsMax: 64, executionTimeoutMs: 10000, maxRequestBytes: 1048576 },
    credentials: { shortLived: true, neverExposeProviderSecrets: true, maxTtlSeconds: 300 },
    controls: { auditRequired: true, ownerKillSwitchRequired: true, outputTreatedAsUntrusted: true, noDirectDatabaseAccess: true }
  };
}

test("accepts strict microVM profile but explicitly does not enable execution", () => {
  const result = validatePluginWorkerProfile(profile(), manifest());
  assert.equal(result.isolation.mode, "microvm");
  assert.equal(result.enforcementImplemented, false);
  assert.equal(result.executionEnabled, false);
  assert.equal(result.identity.capabilities, "drop-all");
});

test("accepts WASM isolation when all host-boundary controls are disabled", () => {
  const value = profile(); value.isolation.mode = "wasm";
  assert.equal(validatePluginWorkerProfile(value, manifest()).isolation.mode, "wasm");
});

test("rejects host process, host network, IPC, writable root and host mounts", () => {
  for (const change of [
    p => { p.isolation.hostProcessAccess = true; },
    p => { p.isolation.hostNetworkNamespace = true; },
    p => { p.isolation.hostIpc = true; },
    p => { p.filesystem.rootReadOnly = false; },
    p => { p.filesystem.noHostMounts = false; },
    p => { p.filesystem.noDockerSocket = false; }
  ]) {
    const p = profile(); change(p);
    assert.throws(() => validatePluginWorkerProfile(p, manifest()));
  }
});

test("rejects unbounded resources, weak identity and missing kill-switch/audit controls", () => {
  for (const change of [
    p => { p.resources.memoryMiB = 99999; },
    p => { p.resources.pidsMax = 10000; },
    p => { p.resources.executionTimeoutMs = 999999; },
    p => { p.identity.nonRoot = false; },
    p => { p.identity.capabilities = "all"; },
    p => { p.credentials.neverExposeProviderSecrets = false; },
    p => { p.controls.ownerKillSwitchRequired = false; },
    p => { p.controls.noDirectDatabaseAccess = false; }
  ]) {
    const p = profile(); change(p);
    assert.throws(() => validatePluginWorkerProfile(p, manifest()));
  }
});

test("egress must be default-deny and a subset of the plugin manifest", () => {
  const open = profile(); open.network.defaultDeny = false;
  assert.throws(() => validatePluginWorkerProfile(open, manifest()), /default-deny/);
  const external = profile(); external.network.egressHosts = ["evil.example"];
  assert.throws(() => validatePluginWorkerProfile(external, manifest()), /subset/);
});

test("profile must match exact manifest and reject unknown fields", () => {
  const wrong = profile(); wrong.version = "2.0.0";
  assert.throws(() => validatePluginWorkerProfile(wrong, manifest()), /does not match/);
  const extra = profile(); extra.command = "node plugin.js";
  assert.throws(() => validatePluginWorkerProfile(extra, manifest()), /Unknown worker profile field/);
  assert.throws(() => validatePluginWorkerProfile(profile(), null), /metadata-only plugin manifest/);
});

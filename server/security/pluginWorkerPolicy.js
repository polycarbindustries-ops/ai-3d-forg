const SCOPE = /^[a-z][a-z0-9.-]{1,63}:(read|write|execute|invoke)$/;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function integer(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

export function validatePluginWorkerProfile(input, manifest) {
  if (!object(input) || input.schemaVersion !== 1) throw new TypeError("Worker profile schema version 1 is required.");
  if (!manifest || manifest.executionEnabled !== false || typeof manifest.pluginId !== "string") throw new TypeError("A validated metadata-only plugin manifest is required.");
  const keys = new Set(["schemaVersion", "pluginId", "version", "isolation", "network", "filesystem", "identity", "resources", "credentials", "controls"]);
  for (const key of Object.keys(input)) if (!keys.has(key)) throw new TypeError(`Unknown worker profile field: ${key}.`);
  if (input.pluginId !== manifest.pluginId || input.version !== manifest.version) throw new TypeError("Worker profile does not match the exact plugin manifest version.");
  if (!object(input.isolation) || !["microvm", "wasm"].includes(input.isolation.mode)) throw new TypeError("Untrusted plugins require microVM or WASM isolation.");
  if (input.isolation.hostProcessAccess !== false || input.isolation.hostNetworkNamespace !== false || input.isolation.hostIpc !== false) throw new TypeError("Host process, network namespace and IPC access must be disabled.");
  if (!object(input.network) || input.network.defaultDeny !== true || !Array.isArray(input.network.egressHosts) || input.network.egressHosts.length > 20) throw new TypeError("Network must use default-deny egress.");
  if (input.network.egressHosts.some(host => typeof host !== "string" || !HOST.test(host) || !manifest.egressHosts.includes(host))) throw new TypeError("Worker egress must be a subset of manifest-approved hostnames.");
  if (!object(input.filesystem) || input.filesystem.rootReadOnly !== true || input.filesystem.noHostMounts !== true || input.filesystem.noDockerSocket !== true || !integer(input.filesystem.tempSizeMiB, 1, 64)) throw new TypeError("Filesystem isolation requirements are not met.");
  if (!object(input.identity) || input.identity.nonRoot !== true || input.identity.noNewPrivileges !== true || input.identity.capabilities !== "drop-all" || !["strict", "runtime-default"].includes(input.identity.seccompProfile) || input.identity.apparmorRequired !== true) throw new TypeError("Worker must run with a restricted non-root identity.");
  if (!object(input.resources) ||
      !integer(input.resources.cpuMillicores, 100, 2000) ||
      !integer(input.resources.memoryMiB, 64, 2048) ||
      !integer(input.resources.pidsMax, 16, 256) ||
      !integer(input.resources.executionTimeoutMs, 100, 120000) ||
      !integer(input.resources.maxRequestBytes, 1024, 50 * 1024 * 1024)) throw new TypeError("Worker resource limits are outside approved bounds.");
  if (!object(input.credentials) || input.credentials.shortLived !== true || input.credentials.neverExposeProviderSecrets !== true || !integer(input.credentials.maxTtlSeconds, 1, 900)) throw new TypeError("Worker credentials must be short-lived and scoped.");
  if (!object(input.controls) || input.controls.auditRequired !== true || input.controls.ownerKillSwitchRequired !== true || input.controls.outputTreatedAsUntrusted !== true || input.controls.noDirectDatabaseAccess !== true) throw new TypeError("Required worker audit, kill-switch and host-boundary controls are missing.");
  return Object.freeze({
    schemaVersion: 1,
    pluginId: input.pluginId,
    version: input.version,
    isolation: Object.freeze({ mode: input.isolation.mode, hostProcessAccess: false, hostNetworkNamespace: false, hostIpc: false }),
    network: Object.freeze({ defaultDeny: true, egressHosts: Object.freeze([...new Set(input.network.egressHosts)]) }),
    filesystem: Object.freeze({ rootReadOnly: true, noHostMounts: true, noDockerSocket: true, tempSizeMiB: input.filesystem.tempSizeMiB }),
    identity: Object.freeze({ nonRoot: true, noNewPrivileges: true, capabilities: "drop-all", seccompProfile: input.identity.seccompProfile, apparmorRequired: true }),
    resources: Object.freeze({ ...input.resources }),
    credentials: Object.freeze({ shortLived: true, neverExposeProviderSecrets: true, maxTtlSeconds: input.credentials.maxTtlSeconds }),
    controls: Object.freeze({ auditRequired: true, ownerKillSwitchRequired: true, outputTreatedAsUntrusted: true, noDirectDatabaseAccess: true }),
    enforcementImplemented: false,
    executionEnabled: false
  });
}

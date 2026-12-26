import { createHash } from "node:crypto";

const ORIGINS = Object.freeze({
  github:"https://api.github.com",
  gitlab:"https://gitlab.com/api/v4",
  codeberg:"https://codeberg.org/api/v1",
  huggingface:"https://huggingface.co/api",
  npm:"https://registry.npmjs.org",
  pypi:"https://pypi.org/pypi",
  crates:"https://crates.io/api/v1",
  crossref:"https://api.crossref.org"
});
const MAX_BYTES = 128 * 1024;
const DEFAULT_TIMEOUT_MS = 5000;

function bounded(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError(label + " must be a non-empty bounded string.");
  return value.trim();
}

function safeSegments(value, label) {
  const input = bounded(value, 240, label);
  if (/[?#\\\\]/.test(input) || input.split("/").some(part => !part || part === "." || part === "..") || /%2f|%5c/i.test(input)) {
    throw new TypeError(label + " contains an unsafe path segment.");
  }
  return input.split("/").map(segment => encodeURIComponent(decodeURIComponent(segment))).join("/");
}

function buildEndpoint(sourceId, resource) {
  const origin = ORIGINS[sourceId];
  if (!origin) throw new TypeError("This source has no supported JSON metadata adapter.");
  let path;
  switch (sourceId) {
    case "github": path = "/repos/" + safeSegments(resource, "resource"); break;
    case "gitlab": path = "/projects/" + encodeURIComponent(bounded(resource, 240, "resource")); break;
    case "codeberg": path = "/repos/" + safeSegments(resource, "resource"); break;
    case "huggingface": {
      const item = bounded(resource, 240, "resource");
      if (!/^(models|datasets)\\//.test(item)) throw new TypeError("Hugging Face resource must start with models/ or datasets/.");
      path = "/" + safeSegments(item, "resource");
      break;
    }
    case "npm": path = "/" + encodeURIComponent(bounded(resource, 214, "resource")); break;
    case "pypi": path = "/" + encodeURIComponent(bounded(resource, 200, "resource")) + "/json"; break;
    case "crates": path = "/crates/" + encodeURIComponent(bounded(resource, 64, "resource")); break;
    case "crossref": path = "/works/" + encodeURIComponent(bounded(resource, 240, "resource")); break;
    default: throw new TypeError("This source has no supported JSON metadata adapter.");
  }
  return new URL(path, origin + "/");
}

export function listLiveMetadataAdapters() {
  return Object.freeze(Object.keys(ORIGINS).map(sourceId => Object.freeze({
    sourceId, apiOrigin:ORIGINS[sourceId], method:"GET", dataMode:"metadata_only",
    authentication:"none", enabledByDefault:false, codeFetch:false, codeExecution:false,
    modelTraining:false
  })));
}

export async function fetchOfficialMetadata({
  sourceId, resource, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS,
  maxBytes = MAX_BYTES, now = () => new Date()
} = {}) {
  const endpoint = buildEndpoint(sourceId, resource);
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 10000) throw new TypeError("timeoutMs is outside the allowed range.");
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1024 || maxBytes > MAX_BYTES) throw new TypeError("maxBytes is outside the allowed range.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(endpoint.toString(), {
      method:"GET",
      headers:{ Accept:"application/json", "User-Agent":"TITAN-BRAIN-V50 metadata research connector" },
      redirect:"error",
      signal:controller.signal
    });
    if (!response || response.redirected || !response.ok) throw new Error("Official metadata provider returned an unsuccessful response.");
    const contentType = response.headers?.get?.("content-type") ?? "";
    if (!/^(application\\/json|application\\/[^;]+\\+json)(;|$)/i.test(contentType)) throw new TypeError("Only JSON metadata responses are accepted.");
    const declaredLength = Number(response.headers?.get?.("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new RangeError("Metadata response exceeds the configured byte limit.");
    let bytes;
    if (response.body?.getReader) {
      const reader = response.body.getReader();
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new RangeError("Metadata response exceeds the configured byte limit.");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    } else {
      bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > maxBytes) throw new RangeError("Metadata response exceeds the configured byte limit.");
    }
    let metadata;
    try { metadata = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { throw new TypeError("Provider response was not valid JSON."); }
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new TypeError("Provider response must be a JSON object.");
    return Object.freeze({
      sourceId,
      sourceUrl:endpoint.toString(),
      fetchedAt:now().toISOString(),
      httpStatus:response.status,
      contentType:"application/json",
      responseBytes:bytes.byteLength,
      contentHash:createHash("sha256").update(bytes).digest("hex"),
      metadataOnly:true,
      humanReviewRequired:true,
      trainingEligible:false,
      executable:false,
      metadata:Object.freeze(metadata)
    });
  } finally {
    clearTimeout(timer);
  }
}

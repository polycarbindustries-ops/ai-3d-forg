const PROVIDER_ENDPOINTS = Object.freeze({
  openai: "https://api.openai.com/v1/models",
  gemini: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1"
});
const MAX_RESPONSE_BYTES = 64 * 1024;

function readKey(env, name) {
  const value = env[name];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function readBoundedJson(response) {
  const declared = Number(response.headers?.get?.("content-length") || 0);
  if (declared > MAX_RESPONSE_BYTES) throw new Error("provider_probe_response_too_large");
  if (!response.body?.getReader) throw new Error("provider_probe_invalid_response");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("provider_probe_response_too_large");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock?.();
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("provider_probe_invalid_json");
  }
}

function createProbe({ endpoint, key, headerName, validatePayload, fetchImpl }) {
  return async ({ signal } = {}) => {
    if (!key) return { healthy: false, reason: "provider_key_not_configured" };
    if (signal?.aborted) throw new Error("provider_probe_aborted");
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: "GET",
        headers: { [headerName]: headerName === "Authorization" ? `Bearer ${key}` : key, Accept: "application/json" },
        redirect: "error",
        signal
      });
    } catch {
      throw new Error(signal?.aborted ? "provider_probe_aborted" : "provider_probe_network_error");
    }
    if (!response?.ok) throw new Error(`provider_probe_http_${Number(response?.status) || 0}`);
    const payload = await readBoundedJson(response);
    if (!validatePayload(payload)) throw new Error("provider_probe_unexpected_payload");
    return { healthy: true };
  };
}

/**
 * Creates metadata-only, manually-triggered provider probes.
 * No arbitrary URLs, model generation, retries, or background work.
 */
export function createProviderProbeAdapters({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required.");
  const adapters = {};
  const openaiKey = readKey(env, "OPENAI_API_KEY");
  const geminiKey = readKey(env, "GEMINI_API_KEY");
  if (openaiKey) {
    adapters.openai = createProbe({
      endpoint: PROVIDER_ENDPOINTS.openai,
      key: openaiKey,
      headerName: "Authorization",
      validatePayload: value => Array.isArray(value?.data),
      fetchImpl
    });
  }
  if (geminiKey) {
    adapters.gemini = createProbe({
      endpoint: PROVIDER_ENDPOINTS.gemini,
      key: geminiKey,
      headerName: "x-goog-api-key",
      validatePayload: value => Array.isArray(value?.models),
      fetchImpl
    });
  }
  return Object.freeze(adapters);
}

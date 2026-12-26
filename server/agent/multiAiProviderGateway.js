const PROVIDERS = Object.freeze({
  gemini: Object.freeze({
    origin: "https://generativelanguage.googleapis.com",
    keyEnv: "GEMINI_API_KEY",
    path: model => "/v1beta/models/" + encodeURIComponent(model) + ":generateContent"
  }),
  claude: Object.freeze({
    origin: "https://api.anthropic.com",
    keyEnv: "ANTHROPIC_API_KEY",
    path: () => "/v1/messages"
  })
});
const DEFAULT_LIMITS = Object.freeze({ maxCallsPerRun: 3, maxInputChars: 12000, maxOutputTokens: 2048, timeoutMs: 20000 });

function validModel(model) {
  return typeof model === "string" && /^[a-zA-Z0-9._:-]{1,100}$/.test(model);
}
function safeText(value) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= DEFAULT_LIMITS.maxInputChars;
}
function extractText(provider, data) {
  if (provider === "gemini") return (data?.candidates?.[0]?.content?.parts || []).map(p => typeof p.text === "string" ? p.text : "").join("\n");
  return (data?.content || []).filter(p => p.type === "text" && typeof p.text === "string").map(p => p.text).join("\n");
}

/**
 * Multi-provider gateway. No provider is enabled by default. This gateway only
 * uses official HTTPS APIs; browser cookies/subscription sessions are never reused.
 * A zero-spend cap and confirmed included/free quota are mandatory before calls.
 */
export function createMultiAiGateway({ providers = {}, env = {}, fetchImpl, now = () => Date.now() } = {}) {
  const send = fetchImpl || globalThis.fetch;
  const counts = new Map();
  async function generate({ provider, model, prompt, ownerApproved = false, dataClass = "public", freeQuotaVerified = false, maxSpendUsd = 0 } = {}) {
    const spec = PROVIDERS[provider];
    if (!spec) return Object.freeze({ ok: false, reason: "unsupported-provider" });
    const cfg = providers[provider] || {};
    if (cfg.enabled !== true) return Object.freeze({ ok: false, reason: "provider-disabled" });
    if (!ownerApproved || cfg.ownerApproved !== true) return Object.freeze({ ok: false, reason: "owner-approval-required" });
    if (dataClass !== "public" && dataClass !== "owner-approved") return Object.freeze({ ok: false, reason: "data-class-not-allowed" });
    if (freeQuotaVerified !== true || cfg.freeQuotaVerified !== true || maxSpendUsd !== 0 || cfg.maxSpendUsd !== 0) return Object.freeze({ ok: false, reason: "zero-spend-verified-quota-required" });
    if (!validModel(model) || !safeText(prompt)) return Object.freeze({ ok: false, reason: "invalid-model-or-prompt" });
    if (typeof send !== "function") return Object.freeze({ ok: false, reason: "fetch-unavailable" });
    const count = counts.get(provider) || 0;
    const maxCalls = Math.min(Number.isInteger(cfg.maxCallsPerRun) ? cfg.maxCallsPerRun : DEFAULT_LIMITS.maxCallsPerRun, DEFAULT_LIMITS.maxCallsPerRun);
    if (count >= maxCalls) return Object.freeze({ ok: false, reason: "provider-call-limit-reached" });
    const key = env[spec.keyEnv];
    if (typeof key !== "string" || key.length < 8 || key.length > 512) return Object.freeze({ ok: false, reason: "provider-credential-not-configured" });
    const controller = new AbortController();
    const timeoutMs = Math.min(Number.isInteger(cfg.timeoutMs) ? cfg.timeoutMs : DEFAULT_LIMITS.timeoutMs, DEFAULT_LIMITS.timeoutMs);
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let url = spec.origin + spec.path(model);
    let headers = { "content-type": "application/json" };
    let body;
    if (provider === "gemini") {
      headers["x-goog-api-key"] = key;
      body = { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: DEFAULT_LIMITS.maxOutputTokens } };
    } else {
      headers["x-api-key"] = key;
      headers["anthropic-version"] = "2023-06-01";
      body = { model, max_tokens: DEFAULT_LIMITS.maxOutputTokens, messages: [{ role: "user", content: prompt }] };
    }
    try {
      counts.set(provider, count + 1);
      const response = await send(url, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal, redirect: "error" });
      if (!response?.ok) return Object.freeze({ ok: false, reason: "provider-request-failed", status: response?.status || 0 });
      const data = await response.json();
      const text = extractText(provider, data);
      if (!text) return Object.freeze({ ok: false, reason: "empty-provider-response" });
      return Object.freeze({ ok: true, provider, model, text, usage: data?.usageMetadata || data?.usage || null, costUsd: 0, billingAssumption: "verified-included-or-free-quota", requiresReview: true });
    } catch (error) {
      return Object.freeze({ ok: false, reason: error?.name === "AbortError" ? "provider-timeout" : "provider-transport-failed" });
    } finally {
      clearTimeout(timer);
    }
  }
  return Object.freeze({ generate, providers: Object.freeze(["gemini", "claude"]), defaults: DEFAULT_LIMITS });
}

import { getAdvisories, recordAdvisory } from "./advisory.js";

const PROVIDERS = [
  { id: "gemini", label: "Google Gemini", envKey: "GEMINI_API_KEY", defaultModel: "gemini-2.5-flash", endpoint: "gemini" },
  { id: "groq", label: "Groq", envKey: "GROQ_API_KEY", defaultModel: "llama-3.3-70b-versatile", endpoint: "groq" },
  { id: "cohere", label: "Cohere", envKey: "COHERE_API_KEY", defaultModel: "command-a-plus-05-2026" },
  { id: "cloudflare", label: "Cloudflare Workers AI", envKey: "CLOUDFLARE_API_TOKEN", accountEnvKey: "CLOUDFLARE_ACCOUNT_ID", defaultModel: "@cf/meta/llama-3.1-8b-instruct", endpoint: "cloudflare" }
];

const MAX_HISTORY = 20;
const MAX_TEXT = 8000;
const REQUEST_TIMEOUT_MS = 20000;
const SUPPORTED_LIVE = new Set(["gemini", "groq", "cloudflare"]);

function configured(provider, env) {
  return typeof env[provider.envKey] === "string" && env[provider.envKey].trim().length > 0 &&
    (!provider.accountEnvKey || (typeof env[provider.accountEnvKey] === "string" && env[provider.accountEnvKey].trim().length > 0));
}

function freeTierGate(env) {
  const acknowledged = env.TITAN_ZERO_SPEND_CONFIRMED === "true";
  const allowed = new Set(String(env.TITAN_FREE_PROVIDER_ALLOWLIST || "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean));
  return { acknowledged, allowed };
}

export function getProviderStatuses(env = process.env) {
  const gate = freeTierGate(env);
  return PROVIDERS.map(provider => {
    const isConfigured = configured(provider, env);
    const supported = SUPPORTED_LIVE.has(provider.id);
    const allowlisted = gate.allowed.has(provider.id);
    const enabled = Boolean(isConfigured && supported && gate.acknowledged && allowlisted);
    const reason = !isConfigured ? "Server credential is missing." :
      !supported ? "Live adapter is not implemented for this provider." :
      !gate.acknowledged ? "Owner has not confirmed this account is restricted to a genuinely free tier with no billable fallback." :
      !allowlisted ? "Provider is not in TITAN_FREE_PROVIDER_ALLOWLIST." :
      "Enabled by explicit zero-spend owner attestation; runtime quota is checked on each request.";
    return {
      id: provider.id,
      label: provider.label,
      configured: isConfigured,
      enabled,
      mode: enabled ? "explicit-free-tier-owner-attestation" : "locked-zero-spend",
      model: env[provider.id.toUpperCase() + "_MODEL"] || provider.defaultModel,
      status: enabled ? "eligible-by-owner-attestation" : "locked",
      reason,
      credentialLocation: "server-environment",
      advisory: {
        decision: enabled ? "owner-attested-free-tier" : "advisory-only",
        applied: false,
        note: reason
      }
    };
  });
}

export function normalizeProviderChat(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "INVALID_BODY" };
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length || messages.length > MAX_HISTORY) return { ok: false, error: "INVALID_MESSAGE_COUNT" };
  const normalized = [];
  for (const message of messages) {
    if (!message || !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" || !message.content.trim() || message.content.length > MAX_TEXT) {
      return { ok: false, error: "INVALID_MESSAGE" };
    }
    normalized.push({ role: message.role, content: message.content.trim() });
  }
  if (normalized.at(-1)?.role !== "user") return { ok: false, error: "LAST_MESSAGE_MUST_BE_USER" };
  return { ok: true, messages: normalized };
}

function safeError(message, code, status = 502, provider = null) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  if (provider) error.provider = provider;
  return error;
}

function classifyHttpError(provider, status) {
  if (status === 401 || status === 403) return safeError(`${provider} authentication failed (HTTP ${status}). Check the server credential and provider account access.`, "PROVIDER_AUTH_FAILED", 502, provider);
  if (status === 429) return safeError(`${provider} free-tier quota or rate limit reached (HTTP 429). No paid fallback was attempted.`, "PROVIDER_FREE_QUOTA_EXHAUSTED", 429, provider);
  if (status >= 500) return safeError(`${provider} is temporarily unavailable (HTTP ${status}). No paid fallback was attempted.`, "PROVIDER_UNAVAILABLE", 503, provider);
  return safeError(`${provider} rejected the request (HTTP ${status}).`, "PROVIDER_REQUEST_REJECTED", 502, provider);
}

async function requestJson(url, options, provider, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw safeError(`${provider} request timed out. No paid fallback was attempted.`, "PROVIDER_TIMEOUT", 503, provider);
    }
    throw safeError(`${provider} could not be reached. Check provider availability and network access.`, "PROVIDER_UNREACHABLE", 503, provider);
  }
  if (!response.ok) throw classifyHttpError(provider, response.status);
  try { return await response.json(); }
  catch { throw safeError(`${provider} returned an unreadable response.`, "PROVIDER_INVALID_RESPONSE", 502, provider); }
}

async function callProvider(provider, messages, env, fetchImpl) {
  const model = env[provider.id.toUpperCase() + "_MODEL"] || provider.defaultModel;
  if (provider.id === "groq") {
    const data = await requestJson("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 1200 })
    }, "Groq", fetchImpl);
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) throw safeError("Groq returned an empty answer.", "PROVIDER_EMPTY_RESPONSE", 502, "Groq");
    return text.trim();
  }
  if (provider.id === "gemini") {
    const data = await requestJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: messages.map(item => ({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content }] })) })
    }, "Google Gemini", fetchImpl);
    const text = data?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("");
    if (typeof text !== "string" || !text.trim()) throw safeError("Google Gemini returned an empty answer.", "PROVIDER_EMPTY_RESPONSE", 502, "Google Gemini");
    return text.trim();
  }
  if (provider.id === "cloudflare") {
    const account = encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID);
    const data = await requestJson(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${encodeURIComponent(model)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages, max_tokens: 1200 })
    }, "Cloudflare Workers AI", fetchImpl);
    const text = data?.result?.response;
    if (typeof text !== "string" || !text.trim()) throw safeError("Cloudflare Workers AI returned an empty answer.", "PROVIDER_EMPTY_RESPONSE", 502, "Cloudflare Workers AI");
    return text.trim();
  }
  throw safeError("No live adapter is available for this provider.", "PROVIDER_ADAPTER_UNAVAILABLE", 503, provider.id);
}

/**
 * Live requests require BOTH an explicit owner zero-spend attestation and an
 * allowlisted provider. Credentials alone never enable a request. This cannot
 * independently inspect a provider account's billing plan; the owner must
 * verify that in the provider dashboard before setting the attestation.
 */
export async function generateProviderReply(body, env = process.env, fetchImpl = globalThis.fetch) {
  const normalized = normalizeProviderChat(body);
  if (!normalized.ok) throw safeError(normalized.error, "INVALID_CHAT_REQUEST", 400);
  const gate = freeTierGate(env);
  const statuses = getProviderStatuses(env);
  if (!gate.acknowledged || !gate.allowed.size) {
    const advisory = recordAdvisory({
      source: "provider-registry", severity: "warning", code: "LIVE_PROVIDER_CALLS_LOCKED",
      title: "Live AI provider calls remain locked",
      message: "No provider was called. Set TITAN_ZERO_SPEND_CONFIRMED=true and explicitly allowlist only providers whose dashboards confirm free-tier-only access and no billable fallback.",
      suggestion: "Verify the provider account's billing and free quota first. Then allowlist exactly one provider; do not enable paid billing or paid fallback."
    });
    const error = safeError("Live AI is locked to protect the zero-spend policy. Verify a provider's free-tier and billing settings, then explicitly allowlist it; no provider request was made.", "LIVE_PROVIDER_CALLS_LOCKED", 503);
    error.advisory = advisory;
    error.advisories = getAdvisories(env, 30);
    error.providerStatuses = statuses;
    throw error;
  }
  const eligible = [...gate.allowed]
    .map(id => PROVIDERS.find(item => item.id === id && SUPPORTED_LIVE.has(item.id) && configured(item, env)))
    .filter(Boolean);
  if (!eligible.length) {
    const error = safeError("No allowlisted, configured, supported provider is ready. Check /api/providers for the exact reason.", "NO_ELIGIBLE_FREE_PROVIDER", 503);
    error.providerStatuses = statuses;
    error.advisories = getAdvisories(env, 30);
    throw error;
  }
  const attempts = [];
  for (const provider of eligible) {
    try {
      const text = await callProvider(provider, normalized.messages, env, fetchImpl);
      const failed = attempts.map(item => item.provider);
      const finalStatuses = statuses.map(item => {
        const attempt = attempts.find(a => a.id === item.id);
        return attempt ? { ...item, status: attempt.status, reason: attempt.message } :
          item.id === provider.id ? { ...item, status: "available", reason: "Live request succeeded." } : item;
      });
      return {
        success: true, text, provider: provider.label,
        model: env[provider.id.toUpperCase() + "_MODEL"] || provider.defaultModel,
        mode: "owner-attested-free-tier", applied: false,
        fallbackUsed: attempts.length > 0, fallbackFrom: failed,
        attempts: [...attempts, { provider: provider.label, status: "success" }],
        providerStatuses: finalStatuses
      };
    } catch (error) {
      const fallbackAllowed = ["PROVIDER_FREE_QUOTA_EXHAUSTED","PROVIDER_UNAVAILABLE","PROVIDER_TIMEOUT","PROVIDER_UNREACHABLE"].includes(error.code);
      attempts.push({ id: provider.id, provider: provider.label, status: error.code === "PROVIDER_FREE_QUOTA_EXHAUSTED" ? "quota-exhausted" : "unavailable", message: error.message });
      if (!fallbackAllowed) break;
    }
  }
  const last = attempts[attempts.length - 1];
  const error = safeError(
    attempts.map(item => `${item.provider}: ${item.message}`).join(" | ") || "All eligible free providers failed.",
    last?.status === "quota-exhausted" ? "PROVIDER_FREE_QUOTA_EXHAUSTED" : "ALL_FREE_PROVIDERS_UNAVAILABLE",
    last?.status === "quota-exhausted" ? 429 : 503,
    last?.provider || null
  );
  error.providerStatuses = statuses.map(item => {
    const attempt = attempts.find(a => a.id === item.id);
    return attempt ? { ...item, status: attempt.status, reason: attempt.message } : item;
  });
  error.attempts = attempts.map(({id,...item})=>item);
  error.advisories = getAdvisories(env, 30);
  throw error;
}

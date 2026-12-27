import { getAdvisories } from "./advisory.js";

const PROVIDERS = [
  {
    id: "gemini",
    label: "Google Gemini",
    envKey: "GEMINI_API_KEY",
    defaultModel: "gemini-3.8-flash",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
    protocol: "gemini"
  },
  {
    id: "groq",
    label: "Groq",
    envKey: "GROQ_API_KEY",
    defaultModel: "llama-3.3-70b-versatile",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    protocol: "openai"
  },
  {
    id: "cohere",
    label: "Cohere",
    envKey: "COHERE_API_KEY",
    defaultModel: "command-a-plus-05-2026",
    endpoint: "https://api.cohere.com/v2/chat",
    protocol: "cohere"
  },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    envKey: "CLOUDFLARE_API_TOKEN",
    accountEnvKey: "CLOUDFLARE_ACCOUNT_ID",
    defaultModel: "@cf/meta/llama-3.1-8b-instruct",
    endpoint: "https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1/chat/completions",
    protocol: "openai"
  }
];

const MAX_HISTORY = 20;
const MAX_TEXT = 8000;
const TIMEOUT_MS = 45000;

export function getProviderStatuses(env = process.env) {
  return PROVIDERS.map(provider => {
    const configured = Boolean(env[provider.envKey] &&
      (!provider.accountEnvKey || env[provider.accountEnvKey]));
    const enabled = false;
    return {
      id: provider.id,
      label: provider.label,
      configured,
      enabled: configured && enabled,
      mode: !configured ? "not-configured" : "disabled-by-zero-spend-policy",
      model: env[provider.id.toUpperCase() + "_MODEL"] || provider.defaultModel,
      credentialLocation: "server-environment",
      advisory: {
        decision: "advisory-only",
        applied: false,
        note: configured
          ? "Credential is present, but authentication and free quota are unverified; live calls remain disabled."
          : "Provider is not configured; no provider call was attempted."
      }
    };
  });
}

export function normalizeProviderChat(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "INVALID_BODY" };
  }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length || messages.length > MAX_HISTORY) {
    return { ok: false, error: "INVALID_MESSAGE_COUNT" };
  }
  const normalized = [];
  for (const message of messages) {
    if (!message || !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" ||
        !message.content.trim() || message.content.length > MAX_TEXT) {
      return { ok: false, error: "INVALID_MESSAGE" };
    }
    normalized.push({ role: message.role, content: message.content.trim() });
  }
  if (normalized.at(-1)?.role !== "user") {
    return { ok: false, error: "LAST_MESSAGE_MUST_BE_USER" };
  }
  return { ok: true, messages: normalized };
}

function safeError(message, code, status = 502) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

async function requestJson(fetchImpl, url, options) {
  let response;
  try {
    response = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw safeError("AI provider could not be reached.", "PROVIDER_NETWORK_ERROR", 502);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const status = response.status === 429 ? 429 : response.status === 401 || response.status === 403 ? 502 : 502;
    throw safeError(
      response.status === 429 ? "AI provider rate limit reached." :
        response.status === 401 || response.status === 403 ? "AI provider authentication failed." :
          "AI provider request failed.",
      response.status === 429 ? "PROVIDER_RATE_LIMIT" :
        response.status === 401 || response.status === 403 ? "PROVIDER_AUTH_FAILED" : "UPSTREAM_PROVIDER_ERROR",
      status
    );
  }
  return payload;
}

function extractOpenAIText(payload) {
  return payload?.choices?.[0]?.message?.content;
}

function extractCohereText(payload) {
  const parts = payload?.message?.content;
  return Array.isArray(parts) ? parts.map(part => typeof part.text === "string" ? part.text : "").join("") : "";
}

export async function generateProviderReply(body, env = process.env, fetchImpl = fetch) {
  // Permanent zero-spend lock: environment variables cannot enable billable calls.
  // Provider adapters remain dormant until a verified free-quota gate is implemented.
  const error = safeError("Live provider calls are locked until a verified free-tier quota guard is available.", "PROVIDER_CALLS_DISABLED", 503);
  error.advisories = getAdvisories(env);
  error.advisory = {
    source: "provider-registry",
    severity: "warning",
    code: "LIVE_PROVIDER_CALLS_LOCKED",
    title: "Provider execution is advisory-only",
    message: "Configured API credentials do not prove authentication or free-tier quota. No external provider call was made.",
    suggestion: "Review provider credentials and current free-tier eligibility manually. Do not enable a provider based only on a suggestion.",
    decision: "advisory-only",
    applied: false
  };
  throw error;
  const normalized = normalizeProviderChat(body);
  if (!normalized.ok) throw safeError(normalized.error, "INVALID_CHAT_REQUEST", 400);

  const requested = typeof body.provider === "string" ? body.provider : "auto";
  const statuses = getProviderStatuses(env);
  const configured = PROVIDERS.filter(p => statuses.find(s => s.id === p.id)?.configured);
  const candidates = requested === "auto"
    ? configured
    : configured.filter(p => p.id === requested);

  if (!["auto", ...PROVIDERS.map(p => p.id)].includes(requested)) {
    throw safeError("Unknown AI provider.", "UNKNOWN_PROVIDER", 400);
  }
  if (!candidates.length) {
    throw safeError(requested === "auto" ? "No supported AI provider is configured." : "Requested AI provider is not configured.", "PROVIDER_NOT_CONFIGURED", 503);
  }

  const failures = [];
  for (const provider of candidates) {
    const model = env[provider.id.toUpperCase() + "_MODEL"] || provider.defaultModel;
    try {
      let payload;
      if (provider.protocol === "gemini") {
        const contents = normalized.messages.map(m => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }]
        }));
        payload = await requestJson(fetchImpl,
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL || provider.defaultModel)}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
            body: JSON.stringify({ contents, generationConfig: { maxOutputTokens: 2048, temperature: 0.7 } })
          });
      } else if (provider.protocol === "cohere") {
        payload = await requestJson(fetchImpl, provider.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.COHERE_API_KEY}` },
          body: JSON.stringify({ model, messages: normalized.messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })), max_tokens: 2048 })
        });
      } else {
        const url = provider.id === "cloudflare"
          ? provider.endpoint.replace("{accountId}", encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID))
          : provider.endpoint;
        const token = provider.id === "cloudflare" ? env.CLOUDFLARE_API_TOKEN : env.GROQ_API_KEY;
        payload = await requestJson(fetchImpl, url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ model, messages: normalized.messages, max_tokens: 2048, temperature: 0.7 })
        });
      }

      const text = (provider.protocol === "gemini"
        ? payload?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("")
        : provider.protocol === "cohere" ? extractCohereText(payload) : extractOpenAIText(payload))?.trim();
      if (!text) throw safeError("AI provider returned an empty response.", "EMPTY_PROVIDER_RESPONSE");
      return { text, provider: provider.id, model, fallbackUsed: failures.length > 0, failedProviders: failures };
    } catch (error) {
      failures.push({ provider: provider.id, code: error.code || "PROVIDER_ERROR" });
      if (requested !== "auto") throw error;
    }
  }
  throw safeError("All configured AI providers failed. Check provider status and server logs.", "ALL_PROVIDERS_FAILED", 502);
}

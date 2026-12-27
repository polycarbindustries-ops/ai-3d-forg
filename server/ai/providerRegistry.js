import { getAdvisories, recordAdvisory } from "./advisory.js";

const PROVIDERS = [
  { id: "gemini", label: "Google Gemini", envKey: "GEMINI_API_KEY", defaultModel: "gemini-3.8-flash" },
  { id: "groq", label: "Groq", envKey: "GROQ_API_KEY", defaultModel: "llama-3.3-70b-versatile" },
  { id: "cohere", label: "Cohere", envKey: "COHERE_API_KEY", defaultModel: "command-a-plus-05-2026" },
  { id: "cloudflare", label: "Cloudflare Workers AI", envKey: "CLOUDFLARE_API_TOKEN", accountEnvKey: "CLOUDFLARE_ACCOUNT_ID", defaultModel: "@cf/meta/llama-3.1-8b-instruct" }
];

const MAX_HISTORY = 20;
const MAX_TEXT = 8000;

export function getProviderStatuses(env = process.env) {
  return PROVIDERS.map(provider => {
    const configured = typeof env[provider.envKey] === "string" && env[provider.envKey].trim().length > 0 &&
      (!provider.accountEnvKey || (typeof env[provider.accountEnvKey] === "string" && env[provider.accountEnvKey].trim().length > 0));
    return {
      id: provider.id,
      label: provider.label,
      configured,
      enabled: false,
      mode: configured ? "advisory-only-zero-spend" : "not-configured",
      model: env[provider.id.toUpperCase() + "_MODEL"] || provider.defaultModel,
      credentialLocation: "server-environment",
      advisory: {
        decision: "advisory-only",
        applied: false,
        note: configured
          ? "Credential is present, but authentication and free-tier eligibility/quota are unverified. No provider call was made."
          : "Provider is not configured. No provider call was attempted."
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

/**
 * Provider execution is intentionally unavailable in this build.
 * This function performs validation and emits a structured advisory only.
 * No network client, provider endpoint, or secret-bearing request is invoked.
 */
export async function generateProviderReply(body, env = process.env) {
  const normalized = normalizeProviderChat(body);
  if (!normalized.ok) {
    throw safeError(normalized.error, "INVALID_CHAT_REQUEST", 400);
  }

  const advisory = recordAdvisory({
    source: "provider-registry",
    severity: "warning",
    code: "LIVE_PROVIDER_CALLS_LOCKED",
    title: "AI provider execution is advisory-only",
    message: "Provider credentials may be present, but authentication and free-tier quota are not independently verified. No external provider request was made.",
    suggestion: "Review any API recommendation manually. Do not change code, provider routing, settings, or quota controls automatically."
  });
  const error = safeError(
    "Live provider calls are disabled by the zero-spend policy. The advisory panel contains the current provider review.",
    "PROVIDER_CALLS_DISABLED",
    503
  );
  error.advisory = advisory;
  error.advisories = getAdvisories(env, 30);
  throw error;
}

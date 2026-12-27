import { recordAdvisory } from "./advisory.js";

const DEFAULT_MODEL = "gemini-3.8-flash";
const MAX_HISTORY = 20;
const MAX_TEXT = 8000;

export function getGeminiProviderStatus(env = process.env) {
  const configured = typeof env.GEMINI_API_KEY === "string" && env.GEMINI_API_KEY.trim().length > 0;
  return {
    id: "gemini",
    configured,
    model: env.GEMINI_MODEL || DEFAULT_MODEL,
    mode: "advisory-only-zero-spend",
    enabled: false,
    credentialLocation: "server-environment",
    advisory: {
      decision: "advisory-only",
      applied: false,
      note: configured
        ? "Server credential detected; authentication and free quota are not verified. No Gemini request was sent."
        : "GEMINI_API_KEY is not configured in the server environment."
    }
  };
}

export function normalizeChatRequest(body) {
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
    normalized.push({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content.trim() }]
    });
  }
  if (normalized[normalized.length - 1].role !== "user") {
    return { ok: false, error: "LAST_MESSAGE_MUST_BE_USER" };
  }
  return { ok: true, contents: normalized };
}

/**
 * Deliberately advisory-only. This adapter never sends a network request.
 * The API key is inspected only for presence and is never returned or logged.
 */
export async function generateGeminiReply(body, env = process.env) {
  const normalized = normalizeChatRequest(body);
  if (!normalized.ok) {
    const error = new Error(normalized.error);
    error.code = "INVALID_CHAT_REQUEST";
    error.status = 400;
    throw error;
  }
  const status = getGeminiProviderStatus(env);
  const advisory = recordAdvisory({
    source: "gemini",
    severity: status.configured ? "warning" : "info",
    code: "GEMINI_ADVISORY_ONLY",
    title: "Gemini provider review",
    message: status.advisory.note,
    suggestion: "Treat any Gemini recommendation as review material only. It must not modify code, settings, provider routing, or safety controls automatically."
  });
  return {
    success: false,
    text: null,
    provider: "gemini",
    model: status.model,
    mode: "advisory-only",
    advisory,
    applied: false
  };
}

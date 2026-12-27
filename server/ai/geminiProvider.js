const DEFAULT_MODEL = "gemini-3.8-flash";
const MAX_HISTORY = 20;
const MAX_TEXT = 8000;

export function getGeminiProviderStatus(env = process.env) {
  return {
    id: "gemini",
    configured: Boolean(env.GEMINI_API_KEY),
    model: env.GEMINI_MODEL || DEFAULT_MODEL,
    mode: env.GEMINI_API_KEY ? "live" : "not-configured",
    credentialLocation: "server-environment"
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

export async function generateGeminiReply(body, env = process.env, fetchImpl = fetch) {
  const status = getGeminiProviderStatus(env);
  if (!status.configured) {
    const error = new Error("Gemini provider is not configured on the server.");
    error.code = "PROVIDER_NOT_CONFIGURED";
    throw error;
  }
  const normalized = normalizeChatRequest(body);
  if (!normalized.ok) {
    const error = new Error(normalized.error);
    error.code = "INVALID_CHAT_REQUEST";
    throw error;
  }
  const model = status.model;
  if (!/^[a-zA-Z0-9.-]{3,80}$/.test(model)) {
    const error = new Error("Configured Gemini model name is invalid.");
    error.code = "INVALID_PROVIDER_CONFIG";
    throw error;
  }
  const response = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents: normalized.contents,
        generationConfig: { maxOutputTokens: 2048, temperature: 0.7 }
      }),
      signal: AbortSignal.timeout(45000)
    }
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Gemini request failed (HTTP ${response.status}).`);
    error.code = "UPSTREAM_PROVIDER_ERROR";
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  const text = payload?.candidates?.[0]?.content?.parts
    ?.map(part => typeof part.text === "string" ? part.text : "")
    .join("").trim();
  if (!text) {
    const error = new Error("Gemini returned no text candidate.");
    error.code = "EMPTY_PROVIDER_RESPONSE";
    error.status = 502;
    throw error;
  }
  return { text, provider: "gemini", model };
}

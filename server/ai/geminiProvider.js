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

function prepare(body, env) {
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
  return { model, contents: normalized.contents };
}

function callGemini(fetchImpl, env, model, contents, method, signal) {
  return fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${method}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents,
        generationConfig: { maxOutputTokens: 2048, temperature: 0.7 }
      }),
      signal
    }
  );
}

function upstreamError(status) {
  const error = new Error(`Gemini request failed (HTTP ${status}).`);
  error.code = "UPSTREAM_PROVIDER_ERROR";
  error.status = status === 429 ? 429 : 502;
  return error;
}

function emptyError() {
  const error = new Error("Gemini returned no text candidate.");
  error.code = "EMPTY_PROVIDER_RESPONSE";
  error.status = 502;
  return error;
}

const textOf = (payload) => payload?.candidates?.[0]?.content?.parts
  ?.map(part => typeof part.text === "string" ? part.text : "")
  .join("") || "";

export async function generateGeminiReply(body, env = process.env, fetchImpl = fetch) {
  const { model, contents } = prepare(body, env);
  const response = await callGemini(fetchImpl, env, model, contents, "generateContent", AbortSignal.timeout(45000));
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw upstreamError(response.status);
  const text = textOf(payload).trim();
  if (!text) throw emptyError();
  return { text, provider: "gemini", model };
}

export async function streamGeminiReply(body, onDelta, env = process.env, fetchImpl = fetch, signal) {
  const { model, contents } = prepare(body, env);
  const limit = AbortSignal.timeout(90000);
  const response = await callGemini(fetchImpl, env, model, contents, "streamGenerateContent?alt=sse",
    signal ? AbortSignal.any([signal, limit]) : limit);
  if (!response.ok) throw upstreamError(response.status);
  const decoder = new TextDecoder();
  let buffer = "";
  let received = false;
  const handle = (line) => {
    if (!line.startsWith("data:")) return;
    let delta = "";
    try { delta = textOf(JSON.parse(line.slice(5))); } catch { return; }
    if (delta) { received = true; onDelta(delta); }
  };
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    lines.forEach(handle);
  }
  handle(buffer + decoder.decode());
  if (!received) throw emptyError();
  return { provider: "gemini", model };
}

import { randomUUID } from "node:crypto";
const DEFAULT_TIMEOUT_MS = 20000;
const MAX_TIMEOUT_MS = 60000;
const MAX_PROMPT_CHARS = 20000;
const MAX_OUTPUT_TOKENS = 4096;
const RETRYABLE_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504]);

function requiredString(value, label, max = 200) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new TypeError(label + " must be a non-empty string within " + max + " characters.");
  }
  return value.trim();
}

function safeEndpoint(value) {
  const url = new URL(requiredString(value, "Provider endpoint", 500));
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new TypeError("Provider endpoint must use HTTPS.");
  }
  if (url.username || url.password || url.hash) throw new TypeError("Provider endpoint cannot contain credentials or fragments.");
  return url;
}

function normalizeProviders(providers) {
  if (!Array.isArray(providers) || providers.length > 12) throw new TypeError("providers must be an array of at most 12 entries.");
  const ids = new Set();
  return providers.map((provider) => {
    const id = requiredString(provider?.id, "Provider id", 64);
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id) || ids.has(id)) throw new TypeError("Provider ids must be unique safe identifiers.");
    ids.add(id);
    const protocol = provider.protocol;
    if (!["openai-chat-completions", "gemini-generate-content"].includes(protocol)) {
      throw new TypeError("Unsupported provider protocol.");
    }
    const endpoint = safeEndpoint(provider.endpoint);
    const model = requiredString(provider.model, "Provider model", 120);
    const apiKey = requiredString(provider.apiKey, "Provider API key", 4096);
    const capabilities = provider.capabilities ?? ["chat"];
    if (!Array.isArray(capabilities) || capabilities.length > 20 || capabilities.some(x => typeof x !== "string" || !/^[a-z0-9._-]{1,40}$/i.test(x))) {
      throw new TypeError("Provider capabilities must be a bounded list of safe identifiers.");
    }
    const priority = provider.priority ?? 100;
    if (!Number.isSafeInteger(priority) || priority < 0 || priority > 10000) throw new RangeError("Provider priority must be between 0 and 10000.");
    return Object.freeze({
      id, protocol, endpoint: endpoint.toString().replace(/\/$/, ""), model, apiKey,
      capabilities: [...new Set(capabilities)], priority,
      enabled: provider.enabled !== false
    });
  });
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 40) throw new TypeError("messages must contain 1 to 40 entries.");
  let total = 0;
  const normalized = messages.map((message) => {
    const role = message?.role;
    if (!["system", "user", "assistant"].includes(role)) throw new TypeError("Unsupported chat message role.");
    const content = requiredString(message.content, "Message content", MAX_PROMPT_CHARS);
    total += content.length;
    return { role, content };
  });
  if (total > MAX_PROMPT_CHARS) throw new RangeError("Combined prompt exceeds 20000 characters.");
  return normalized;
}

function retryable(error) {
  return error?.retryable === true || error?.name === "AbortError";
}

function providerError(message, status, retry) {
  const error = new Error(message);
  error.status = status;
  error.retryable = retry;
  return error;
}

async function callOpenAI(provider, messages, options, fetchImpl, signal) {
  const response = await fetchImpl(provider.endpoint + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + provider.apiKey },
    body: JSON.stringify({
      model: provider.model,
      messages,
      temperature: options.temperature,
      max_tokens: options.maxOutputTokens
    }),
    signal
  });
  if (!response.ok) throw providerError("Provider " + provider.id + " returned HTTP " + response.status + ".", response.status, RETRYABLE_STATUS.has(response.status));
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw providerError("Provider " + provider.id + " returned an empty response.", response.status, false);
  return { text: content, model: data.model || provider.model, usage: data.usage || null };
}

async function callGemini(provider, messages, options, fetchImpl, signal) {
  const endpoint = provider.endpoint.replace(/\/$/, "") + "/models/" + encodeURIComponent(provider.model) + ":generateContent";
  const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n");
  const contents = messages.filter(m => m.role !== "system").map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }]
  }));
  const url = new URL(endpoint);
  url.searchParams.set("key", provider.apiKey);
  const response = await fetchImpl(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents,
      generationConfig: {
        temperature: options.temperature,
        maxOutputTokens: options.maxOutputTokens
      }
    }),
    signal
  });
  if (!response.ok) throw providerError("Provider " + provider.id + " returned HTTP " + response.status + ".", response.status, RETRYABLE_STATUS.has(response.status));
  const data = await response.json();
  const content = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
  if (!content.trim()) throw providerError("Provider " + provider.id + " returned an empty response.", response.status, false);
  return { text: content, model: provider.model, usage: data.usageMetadata || null };
}

export function createMultiProviderRouter({
  providers = [],
  fetchImpl = globalThis.fetch,
  clock = () => Date.now(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  failureThreshold = 2,
  cooldownMs = 30000,
  fallbackAllowlist = [],
  circuitBreakerStore,
  usageGuard,
  providerHealthMonitor,
  providerHealthPolicy = "disabled"
} = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > MAX_TIMEOUT_MS) throw new RangeError("timeoutMs must be between 100ms and 60s.");
  if (!Number.isSafeInteger(failureThreshold) || failureThreshold < 1 || failureThreshold > 10) throw new RangeError("failureThreshold must be between 1 and 10.");
  if (!Number.isSafeInteger(cooldownMs) || cooldownMs < 1000 || cooldownMs > 300000) throw new RangeError("cooldownMs must be between 1s and 5m.");
  const configured = normalizeProviders(providers);
  if (!["disabled", "require-healthy"].includes(providerHealthPolicy)) throw new TypeError("providerHealthPolicy must be disabled or require-healthy.");
  if (providerHealthPolicy === "require-healthy" && (!providerHealthMonitor || typeof providerHealthMonitor.getStatus !== "function")) {
    throw new TypeError("require-healthy policy needs a provider health monitor.");
  }
  function healthSnapshot() {
    if (!providerHealthMonitor || typeof providerHealthMonitor.getStatus !== "function") return new Map();
    const records = providerHealthMonitor.getStatus();
    if (!Array.isArray(records)) throw new Error("Provider health status is invalid.");
    return new Map(records.filter(item => item && typeof item.providerId === "string").map(item => [item.providerId, item.status]));
  }
  function healthAllows(providerId, snapshot) {
    return providerHealthPolicy === "disabled" || snapshot.get(providerId) === "healthy";
  }
  if (!Array.isArray(fallbackAllowlist) || fallbackAllowlist.length > 100) throw new TypeError("fallbackAllowlist must be a bounded array.");
  const configuredIds = new Set(configured.map(p => p.id));
  const fallbackTransitions = new Set(fallbackAllowlist.map(rule => {
    const from = requiredString(rule?.from, "Fallback source", 64);
    const to = requiredString(rule?.to, "Fallback target", 64);
    const capability = requiredString(rule?.capability, "Fallback capability", 40);
    if (!configuredIds.has(from) || !configuredIds.has(to) || from === to || !/^[a-z0-9._-]{1,40}$/i.test(capability)) {
      throw new TypeError("Fallback rules must reference distinct configured providers and a valid capability.");
    }
    return from + "->" + to + ":" + capability;
  }));
  const health = new Map(configured.map(p => [p.id, { failures: 0, openUntil: 0 }]));

  function listProviders() {
    return configured.map(p => ({
      id: p.id, protocol: p.protocol, model: p.model,
      capabilities: [...p.capabilities], priority: p.priority,
      enabled: p.enabled, circuitOpen: health.get(p.id).openUntil > clock(),
      healthStatus: providerHealthPolicy === "disabled" ? "not-enforced" : (() => { try { return healthSnapshot().get(p.id) || "unknown"; } catch { return "unknown"; } })()
    }));
  }

  async function complete({ messages, capability = "chat", preferredProvider, requestId = randomUUID(), signal, temperature = 0.2, maxOutputTokens = 1024 } = {}) {
    const normalizedMessages = normalizeMessages(messages);
    requestId = requiredString(requestId, "requestId", 55);
    if (!/^[a-z0-9][a-z0-9._-]{0,54}$/i.test(requestId)) throw new TypeError("requestId must be a safe idempotency key.");
    if (!usageGuard || typeof usageGuard.reserve !== "function" || typeof usageGuard.settle !== "function" || typeof usageGuard.release !== "function") {
      throw new Error("Paid inference blocked: an approved provider usage budget guard is required.");
    }
    if (!/^[a-z0-9._-]{1,40}$/i.test(capability)) throw new TypeError("Invalid capability.");
    if (preferredProvider !== undefined) requiredString(preferredProvider, "preferredProvider", 64);
    if (typeof temperature !== "number" || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) throw new RangeError("temperature must be between 0 and 2.");
    if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > MAX_OUTPUT_TOKENS) throw new RangeError("maxOutputTokens must be between 1 and 4096.");
    if (signal?.aborted) throw signal.reason || new Error("Request cancelled.");
    let providerHealth;
    try { providerHealth = healthSnapshot(); }
    catch (error) {
      if (providerHealthPolicy === "require-healthy") throw new Error("Provider health unavailable; strict health policy blocked inference.");
      providerHealth = new Map();
    }
    const candidates = configured.filter(p => p.enabled && p.capabilities.includes(capability) && health.get(p.id).openUntil <= clock() && healthAllows(p.id, providerHealth))
      .sort((a,b) => a.priority-b.priority || a.id.localeCompare(b.id));
    if (preferredProvider) candidates.sort((a,b) => (a.id===preferredProvider?-1:0)-(b.id===preferredProvider?-1:0));
    if (!candidates.length) throw new Error(providerHealthPolicy === "require-healthy" ? "No provider passed enabled, capability, circuit-breaker and health policy checks for capability: " + capability : "No healthy configured provider supports capability: " + capability);
    const errors = [];
    let budgetAllowed = false;
    const promptChars = normalizedMessages.reduce((sum, message) => sum + message.content.length, 0);
    for (let i=0;i<candidates.length;i++) {
      const provider = candidates[i];
      if (circuitBreakerStore) {
        const persistentState = await circuitBreakerStore.getState(provider.id);
        if (persistentState.openUntil > clock()) { errors.push({provider:provider.id,message:"Persistent provider circuit is open."}); break; }
      }
      if (i > 0) {
        const previous = candidates[i - 1];
        if (!fallbackTransitions.has(previous.id + "->" + provider.id + ":" + capability)) {
          errors.push({ provider: provider.id, message: "Explicit provider fallback policy denied this transition." });
          break;
        }
      }
      const reservation = await usageGuard.reserve({
        providerId: provider.id, requestId: requestId + "." + provider.id, promptChars,
        maxOutputTokens
      });
      if (!reservation || reservation.allowed !== true || !reservation.reservationId) {
        if (reservation?.reason === "duplicate_request_id") throw new Error("Duplicate request ID rejected; provider fallback is blocked to prevent duplicate work.");
        errors.push({ provider: provider.id, message: reservation?.reason || "Provider budget denied." });
        continue;
      }
      budgetAllowed = true;
      let inferenceCompleted = false;
      const controller = new AbortController();
      const abort = () => controller.abort(signal.reason || new Error("Request cancelled."));
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort(new Error("Provider request timed out."));
      }, timeoutMs);
      try {
        const options = { temperature, maxOutputTokens };
        const result = provider.protocol === "openai-chat-completions"
          ? await callOpenAI(provider, normalizedMessages, options, fetchImpl, controller.signal)
          : await callGemini(provider, normalizedMessages, options, fetchImpl, controller.signal);
        inferenceCompleted = true;
        const inputTokens = Number(result.usage?.prompt_tokens ?? result.usage?.promptTokenCount ?? Math.ceil(promptChars / 3));
        const outputTokens = Number(result.usage?.completion_tokens ?? result.usage?.candidatesTokenCount ?? maxOutputTokens);
        const settled = await usageGuard.settle({ reservationId: reservation.reservationId, inputTokens, outputTokens });
        if (!(settled === true || settled?.settled === true)) throw new Error("Usage settlement failed; reservation remains held to prevent unmetered inference.");
        health.set(provider.id, { failures: 0, openUntil: 0 });
        if (circuitBreakerStore) await circuitBreakerStore.recordSuccess(provider.id);
        return Object.freeze({
          success: true, provider: provider.id, model: result.model,
          text: result.text, usage: result.usage,
          providerSuspended: settled?.suspended === true,
          attempts: i + 1, fallbackUsed: i > 0
        });
      } catch (error) {
        if (inferenceCompleted) throw error;
        try { await usageGuard.release(reservation.reservationId); } catch {}
        if (signal?.aborted) throw signal.reason || error;
        if (timedOut && error && typeof error === "object") error.retryable = true;
        const state = health.get(provider.id);
        const failures = state.failures + 1;
        health.set(provider.id, {
          failures,
          openUntil: failures >= failureThreshold ? clock() + cooldownMs : 0
        });
        if (circuitBreakerStore) await circuitBreakerStore.recordFailure(provider.id,{failureThreshold,cooldownMs});
        errors.push({ provider: provider.id, message: String(error?.message || error).slice(0, 300) });
        if (!retryable(error)) break;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      }
    }
    const error = new Error(budgetAllowed ? "All eligible AI providers failed or declined the request." : "No eligible provider has an enabled budget for this request.");
    error.providerErrors = errors;
    throw error;
  }

  return Object.freeze({ complete, listProviders });
}

export function createProviderConfigsFromEnv(env = process.env) {
  const providers = [];
  if (env.OPENAI_API_KEY) providers.push({
    id: "openai", protocol: "openai-chat-completions",
    endpoint: env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    model: env.OPENAI_MODEL || "gpt-4o-mini", apiKey: env.OPENAI_API_KEY,
    priority: Number(env.OPENAI_PRIORITY || 10), capabilities: ["chat","reasoning","coding"]
  });
  if (env.GEMINI_API_KEY) providers.push({
    id: "gemini", protocol: "gemini-generate-content",
    endpoint: env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta",
    model: env.GEMINI_MODEL || "gemini-2.0-flash",
    apiKey: env.GEMINI_API_KEY,
    priority: Number(env.GEMINI_PRIORITY || 20), capabilities: ["chat","reasoning","coding","vision"]
  });
  return providers;
}

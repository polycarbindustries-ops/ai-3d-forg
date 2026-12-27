const KEY = "titan-access-code";
const DEFAULT_TIMEOUT_MS = 25_000;
const MAX_TIMEOUT_MS = 600_000;
const MAX_GET_RETRIES = 2;
const RETRYABLE_STATUS = new Set([408, 425, 429, 502, 503, 504]);
let memory = "";

export function getAccessCode() {
  try { return localStorage.getItem(KEY) || memory; } catch { return memory; }
}

export function setAccessCode(value) {
  const normalized = String(value || "").trim();
  memory = normalized;
  try {
    if (normalized) localStorage.setItem(KEY, normalized);
    else localStorage.removeItem(KEY);
  } catch {
    // Memory-only operation is intentional when browser storage is unavailable.
  }
}

function retryDelay(response, attempt, baseDelayMs) {
  const retryAfter = response?.headers?.get?.("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 5000);
    const dateDelay = Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(dateDelay) && dateDelay > 0) return Math.min(dateDelay, 5000);
  }
  return Math.min(baseDelayMs * (2 ** attempt), 4000);
}

function waitForRetry(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const error = new Error("Request was aborted.");
      error.name = "AbortError";
      reject(error);
      return;
    }
    const timer = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener("abort", abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      const error = new Error("Request was aborted.");
      error.name = "AbortError";
      reject(error);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}

/**
 * Authenticated API fetch with a bounded per-attempt timeout.
 * Safe GET requests may retry transient transport/server failures.
 * Mutating requests are never retried automatically to avoid duplicate work.
 * Returns the native Response so existing callers and streaming consumers remain compatible.
 */
export async function apiFetch(url, options = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = 1,
    retryBaseDelayMs = 300,
    ...requestOptions
  } = options;

  const method = String(requestOptions.method || "GET").toUpperCase();
  const canRetry = method === "GET";
  const retryLimit = canRetry
    ? Math.max(0, Math.min(MAX_GET_RETRIES, Number.isInteger(retries) ? retries : 1))
    : 0;
  const timeout = Math.max(1, Math.min(MAX_TIMEOUT_MS, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));
  const baseDelay = Math.max(0, Math.min(2000, Number(retryBaseDelayMs) || 0));
  const headers = new Headers(requestOptions.headers || {});
  const code = getAccessCode();
  if (code) headers.set("Authorization", "Bearer " + code);

  let lastError;
  if (requestOptions.signal?.aborted) {
    const error = new Error("Request was aborted.");
    error.name = "AbortError";
    throw error;
  }
  for (let attempt = 0; attempt <= retryLimit; attempt += 1) {
    const controller = new AbortController();
    const externalSignal = requestOptions.signal;
    let timedOut = false;
    const abortFromCaller = () => controller.abort(externalSignal?.reason);
    if (externalSignal?.aborted) abortFromCaller();
    else externalSignal?.addEventListener("abort", abortFromCaller, { once: true });

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error("API request timed out."));
    }, timeout);

    let response;
    try {
      response = await fetch(url, {
        ...requestOptions,
        method,
        headers,
        signal: controller.signal
      });
    } catch (error) {
      lastError = error;
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", abortFromCaller);
      if (externalSignal?.aborted || attempt >= retryLimit) {
        if (timedOut) {
          const timeoutError = new Error(`API request timed out after ${timeout} ms.`);
          timeoutError.name = "TimeoutError";
          timeoutError.cause = error;
          throw timeoutError;
        }
        throw error;
      }
      await waitForRetry(Math.min(baseDelay * (2 ** attempt), 4000), externalSignal);
      continue;
    }

    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", abortFromCaller);

    if (!RETRYABLE_STATUS.has(response.status) || attempt >= retryLimit) return response;
    await waitForRetry(retryDelay(response, attempt, baseDelay), externalSignal);
  }

  throw lastError || new Error("API request failed.");
}

export const API_CLIENT_POLICY = Object.freeze({
  timeoutMs: DEFAULT_TIMEOUT_MS,
  maxTimeoutMs: MAX_TIMEOUT_MS,
  maxGetRetries: MAX_GET_RETRIES,
  mutatingRequestRetries: 0,
  retriesOnlyFor: "GET",
  authSource: "user-supplied owner code; backend validates against an environment secret; no secret embedded in source"
});

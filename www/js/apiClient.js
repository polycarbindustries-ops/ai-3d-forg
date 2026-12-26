const DEFAULT_API_BASE_URL = "https://ai-3d-forg.onrender.com";

function isBearerTokenShape(value) {
  return typeof value === "string" &&
    value.length <= 8192 &&
    /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}

export function createApiClient({
  baseUrl = DEFAULT_API_BASE_URL,
  fetchImpl = (...args) => fetch(...args),
  createObjectURL = (blob) => URL.createObjectURL(blob)
} = {}) {
  let bearerToken = null;

  function setToken(value) {
    const candidate = String(value || "").trim();
    if (!isBearerTokenShape(candidate)) {
      throw new TypeError("Enter a valid three-part signed bearer token.");
    }
    bearerToken = candidate;
    return true;
  }

  function clearToken() {
    bearerToken = null;
  }

  function hasSession() {
    return Boolean(bearerToken);
  }

  async function request(path, options = {}) {
    if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
      throw new TypeError("API path must be a same-origin absolute path.");
    }
    const headers = new Headers(options.headers || {});
    if (bearerToken) headers.set("Authorization", `Bearer ${bearerToken}`);
    const response = await fetchImpl(`${baseUrl}${path}`, { ...options, headers });
    if (response.status === 401) {
      clearToken();
      throw new Error("Session expired or token rejected. Sign in again.");
    }
    if (response.status === 423) {
      throw new Error("TITAN Emergency Stop is active. Owner action is required.");
    }
    return response;
  }

  async function loadModelObjectUrl(modelUrl) {
    const parsed = new URL(modelUrl, baseUrl);
    const base = new URL(baseUrl);
    if (parsed.origin !== base.origin || !parsed.pathname.startsWith("/api/models/")) {
      throw new TypeError("Model URL is outside the authenticated model API.");
    }
    const response = await request(parsed.pathname + parsed.search);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Model download failed (${response.status}).`);
    }
    return createObjectURL(await response.blob());
  }

  return Object.freeze({ setToken, clearToken, hasSession, request, loadModelObjectUrl });
}

export const titanApi = createApiClient();
export { DEFAULT_API_BASE_URL };

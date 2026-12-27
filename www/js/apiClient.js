const KEY = "titan-access-code";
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
  } catch {}
}

export function apiFetch(url, options = {}) {
  const code = getAccessCode();
  const headers = new Headers(options.headers || {});
  if (code) headers.set("Authorization", "Bearer " + code);
  return fetch(url, { ...options, headers });
}

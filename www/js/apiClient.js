// Adds the owner's access code to backend calls. The code stays on this device.
const KEY = "titan-access-code";
let memory = "";

export function getAccessCode() {
  try { return localStorage.getItem(KEY) || memory; } catch { return memory; }
}

export function setAccessCode(value) {
  memory = value;
  try { localStorage.setItem(KEY, value); } catch {}
}

export function apiFetch(url, options = {}) {
  const code = getAccessCode();
  const headers = { ...(options.headers || {}) };
  if (code) headers.Authorization = "Bearer " + code;
  return fetch(url, { ...options, headers });
}

// Reads the backend's Server-Sent Events chat stream.
export async function streamChat(apiBase, messages, onDelta) {
  const response = await apiFetch(apiBase + "/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages })
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw Object.assign(new Error(result.error || "AI provider unavailable"), { code: result.code, status: response.status });
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop();
    for (const event of events) {
      if (!event.startsWith("data:")) continue;
      const data = JSON.parse(event.slice(5));
      if (data.delta) { text += data.delta; onDelta(text); }
      if (data.error) throw Object.assign(new Error(data.error), { code: data.code, status: 502 });
      if (data.done) return { text, model: data.model };
    }
    if (done) throw new Error("The reply was cut off.");
  }
}

const DEFAULT_API_BASE = "https://ai-3d-forg.onrender.com";
const REQUIRED_PROVIDERS = Object.freeze(["groq", "gemini", "cloudflare"]);

export function classifyProviderHealth(provider) {
  if (!provider || typeof provider !== "object") return "UNKNOWN";
  if (provider.enabled === true && provider.configured === true) return "ELIGIBLE";
  if (provider.configured !== true) return "NOT CONFIGURED";
  return "LOCKED";
}

export function normalizeProviderHealth(payload) {
  const rows = Array.isArray(payload?.providers) ? payload.providers : [];
  return REQUIRED_PROVIDERS.map(id => {
    const provider = rows.find(item => item?.id === id);
    return { id, status: classifyProviderHealth(provider), reason: provider?.reason || "No provider status was returned." };
  });
}

export async function fetchProviderHealth({ fetchImpl = globalThis.fetch, apiBase = DEFAULT_API_BASE } = {}) {
  if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable.");
  const base = apiBase.endsWith("/") ? apiBase.slice(0, -1) : apiBase;
  const response = await fetchImpl(`${base}/api/providers`, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`Provider status endpoint returned HTTP ${response.status}.`);
  const payload = await response.json();
  return normalizeProviderHealth(payload);
}

export function mountProviderHealthPanel(doc = globalThis.document) {
  if (!doc?.querySelector || doc.getElementById("titanProviderHealth")) return null;
  const main = doc.querySelector(".main-content");
  if (!main) return null;
  const section = doc.createElement("section");
  section.id = "titanProviderHealth";
  section.className = "card titan-provider-health";
  section.innerHTML = `
    <div class="titan-gallery-heading"><div><span class="titan-dashboard-kicker">ZERO-SPEND READINESS</span><h2>Free-tier Provider Health</h2><p>Read-only server configuration check. This does not generate content or consume provider quota.</p></div><button type="button" class="pill-btn" id="titanProviderHealthCheck">Refresh status</button></div>
    <div class="titan-provider-list" id="titanProviderList" aria-live="polite"><span>Not checked yet</span></div>
    <p class="titan-gallery-status" id="titanProviderHealthNote">Live readiness is subject to owner attestation and server-side zero-spend policy; runtime quota is checked only when a provider is actually used.</p>`;
  const button = section.querySelector("#titanProviderHealthCheck");
  button.addEventListener("click", async () => {
    const list = section.querySelector("#titanProviderList");
    const note = section.querySelector("#titanProviderHealthNote");
    button.disabled = true;
    button.textContent = "Checking…";
    try {
      const statuses = await fetchProviderHealth();
      list.replaceChildren(...statuses.map(item => {
        const row = doc.createElement("div");
        row.className = "titan-provider-row";
        const name = doc.createElement("strong");
        name.textContent = item.id;
        const status = doc.createElement("span");
        status.className = `titan-provider-state state-${item.status.toLowerCase().replaceAll(" ", "-")}`;
        status.textContent = item.status;
        row.append(name, status);
        return row;
      }));
      note.textContent = "Updated from /api/providers. Eligible means configured and owner-attested; it is not a live quota guarantee.";
    } catch (error) {
      list.textContent = "Status unavailable — local Three.js workflows remain available.";
      note.textContent = error?.message || "Provider health check failed.";
    } finally {
      button.disabled = false;
      button.textContent = "Refresh status";
    }
  });
  const gallery = doc.getElementById("titanAssetGallery");
  if (gallery?.parentNode === main) main.insertBefore(section, gallery.nextSibling);
  else main.append(section);
  return section;
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => mountProviderHealthPanel(), { once: true });
  else mountProviderHealthPanel();
}

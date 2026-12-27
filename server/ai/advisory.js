const MAX_ADVISORIES = 100;
const MAX_FIELD = 500;
const records = [];

const PROVIDERS = [
  { id: "gemini", label: "Google Gemini", key: "GEMINI_API_KEY", modelKey: "GEMINI_MODEL" },
  { id: "groq", label: "Groq", key: "GROQ_API_KEY", modelKey: "GROQ_MODEL" },
  { id: "cohere", label: "Cohere", key: "COHERE_API_KEY", modelKey: "COHERE_MODEL" },
  { id: "cloudflare", label: "Cloudflare Workers AI", key: "CLOUDFLARE_API_TOKEN", accountKey: "CLOUDFLARE_ACCOUNT_ID", modelKey: "CLOUDFLARE_MODEL" },
  { id: "huggingface", label: "Hugging Face 3D", key: "HF_TOKEN" },
  { id: "tripo", label: "Tripo 3D", key: "TRIPO_API_KEY" }
];

function clean(value, fallback = "") {
  return String(value ?? fallback)
    .replace(/(?:api[_ -]?key|token|secret|authorization|bearer)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|hf_[A-Za-z0-9]{10,}|AIza[A-Za-z0-9_-]{20,})\b/g, "[REDACTED]")
    .slice(0, MAX_FIELD);
}

function makeRecord(input = {}) {
  const severity = ["info", "warning", "error"].includes(input.severity) ? input.severity : "info";
  return Object.freeze({
    id: clean(input.id || `adv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    source: clean(input.source || "titan-system"),
    severity,
    code: clean(input.code || "GENERAL_ADVISORY"),
    title: clean(input.title || "Advisory / Suggestion"),
    message: clean(input.message || "A provider or system advisory was received."),
    suggestion: clean(input.suggestion || "Review this suggestion manually before making any changes."),
    decision: "advisory-only",
    applied: false,
    receivedAt: new Date().toISOString()
  });
}

export function recordAdvisory(input) {
  const record = makeRecord(input);
  records.unshift(record);
  if (records.length > MAX_ADVISORIES) records.length = MAX_ADVISORIES;
  // Logs contain sanitized advisory metadata only; never log request bodies or credentials.
  console.info("[TITAN_ADVISORY]", JSON.stringify({
    id: record.id,
    source: record.source,
    severity: record.severity,
    code: record.code,
    decision: record.decision,
    applied: false
  }));
  return record;
}

export function getAdvisories(env = process.env, limit = 30) {
  const providerAdvisories = PROVIDERS.map(provider => {
    const configured = typeof env[provider.key] === "string" && env[provider.key].trim().length > 0 &&
      (!provider.accountKey || (typeof env[provider.accountKey] === "string" && env[provider.accountKey].trim().length > 0));
    return makeRecord({
      id: `provider-${provider.id}`,
      source: provider.id,
      severity: configured ? "info" : "warning",
      code: configured ? "CREDENTIAL_PRESENT_NOT_VERIFIED" : "PROVIDER_NOT_CONFIGURED",
      title: `${provider.label}: ${configured ? "credential detected" : "not configured"}`,
      message: configured
        ? "A server-side environment credential is present. Authentication, current free-tier eligibility and remaining quota have not been independently verified. No provider call was made."
        : "No complete server-side credential configuration was detected. The provider remains unavailable.",
      suggestion: configured
        ? "Keep this provider disabled until free-tier eligibility and remaining quota are independently verified. Treat any provider suggestion as review-only."
        : "Configure credentials privately in the server environment only if this provider is genuinely needed and its free-tier terms are verified."
    });
  });
  const safeLimit = Number.isInteger(limit) ? Math.max(0, Math.min(limit, 100)) : 30;
  return [...records.slice(0, safeLimit), ...providerAdvisories].slice(0, safeLimit + PROVIDERS.length);
}

export function normalizeExternalAdvisory(input, source = "external-provider") {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "INVALID_ADVISORY" };
  }
  const message = typeof input.message === "string" ? input.message.trim() : "";
  const suggestion = typeof input.suggestion === "string" ? input.suggestion.trim() : "";
  if (!message || message.length > MAX_FIELD || suggestion.length > MAX_FIELD) {
    return { ok: false, error: "INVALID_ADVISORY_CONTENT" };
  }
  return {
    ok: true,
    advisory: recordAdvisory({
      source,
      severity: input.severity,
      code: input.code,
      title: input.title,
      message,
      suggestion
    })
  };
}

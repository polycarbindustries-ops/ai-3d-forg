const OPTIONAL_PROVIDER_REQUIREMENTS = {
  GEMINI_API_KEY: "Google Gemini",
  GROQ_API_KEY: "Groq",
  COHERE_API_KEY: "Cohere",
  CLOUDFLARE_API_TOKEN: "Cloudflare Workers AI",
  CLOUDFLARE_ACCOUNT_ID: "Cloudflare Workers AI"
};

const FEATURE_REQUIREMENTS = {
  HF_TOKEN: "Hugging Face image-to-3D generation",
  TRIPO_API_KEY: "Tripo 3D generation (only if enabled)"
};

export function inspectEnvironment(env = process.env) {
  const present = key => typeof env[key] === "string" && env[key].trim().length > 0;
  const cloudflareReady = present("CLOUDFLARE_API_TOKEN") && present("CLOUDFLARE_ACCOUNT_ID");
  const providers = {
    gemini: { configured: present("GEMINI_API_KEY"), enabled: false },
    groq: { configured: present("GROQ_API_KEY"), enabled: false },
    cohere: { configured: present("COHERE_API_KEY"), enabled: false, note: "Trial credentials must not be used for commercial workloads." },
    cloudflare: { configured: cloudflareReady, enabled: false }
  };
  const missingOptional = Object.entries(OPTIONAL_PROVIDER_REQUIREMENTS)
    .filter(([key]) => !present(key))
    .map(([key, label]) => ({ key, label }));
  const missingFeatures = Object.entries(FEATURE_REQUIREMENTS)
    .filter(([key]) => !present(key))
    .map(([key, label]) => ({ key, label }));
  return {
    status: "configuration-inspected",
    providers,
    features: {
      huggingFace3D: { configured: present("HF_TOKEN"), enabled: present("HF_TOKEN") },
      tripo: { configured: present("TRIPO_API_KEY"), enabled: false }
    },
    missingOptional,
    missingFeatures,
    costPolicy: {
      freeTierOnly: true,
      paidCallsAllowed: false,
      liveCallsEnabled: env.TITAN_AI_CALLS_ENABLED === "true",
      defaultLiveCallsEnabled: false
    }
  };
}

export function validateStartupEnvironment(env = process.env) {
  const port = Number(env.PORT || 3000);
  const errors = [];
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push("PORT must be an integer between 1 and 65535.");
  if (env.CLOUDFLARE_API_TOKEN && !env.CLOUDFLARE_ACCOUNT_ID) {
    errors.push("CLOUDFLARE_ACCOUNT_ID is required when CLOUDFLARE_API_TOKEN is configured.");
  }
  if (env.CLOUDFLARE_ACCOUNT_ID && !env.CLOUDFLARE_API_TOKEN) {
    errors.push("CLOUDFLARE_API_TOKEN is required when CLOUDFLARE_ACCOUNT_ID is configured.");
  }
  return { ok: errors.length === 0, errors, diagnostics: inspectEnvironment(env) };
}

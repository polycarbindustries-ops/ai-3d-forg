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
const isPresent = (env, key) => typeof env[key] === "string" && env[key].trim().length > 0;

export function inspectEnvironment(env = process.env) {
  const cloudflareReady = isPresent(env, "CLOUDFLARE_API_TOKEN") && isPresent(env, "CLOUDFLARE_ACCOUNT_ID");
  const ownerAccessCodeLength = typeof env.TITAN_ACCESS_CODE === "string" ? env.TITAN_ACCESS_CODE.trim().length : 0;
  const accessCodeLengthBucket = ownerAccessCodeLength === 0 ? "0" : ownerAccessCodeLength < 16 ? "1-15" : "16+";
  const zeroSpendConfirmed = env.TITAN_ZERO_SPEND_CONFIRMED === "true";
  const allowlistedProviders = String(env.TITAN_FREE_PROVIDER_ALLOWLIST || "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  const provider = (configured, id) => {
    const enabled = configured && zeroSpendConfirmed && allowlistedProviders.includes(id) && ["gemini", "groq", "cloudflare"].includes(id);
    return { configured, enabled, status: enabled ? "owner-attested-free-tier" : "locked-zero-spend" };
  };
  const providers = {
    gemini: provider(isPresent(env, "GEMINI_API_KEY"), "gemini"),
    groq: provider(isPresent(env, "GROQ_API_KEY"), "groq"),
    cohere: { configured: isPresent(env, "COHERE_API_KEY"), enabled: false, status: "adapter-not-implemented" },
    cloudflare: provider(cloudflareReady, "cloudflare")
  };
  const missingOptional = Object.entries(OPTIONAL_PROVIDER_REQUIREMENTS).filter(([key]) => !isPresent(env, key)).map(([key, label]) => ({ key, label }));
  const missingFeatures = Object.entries(FEATURE_REQUIREMENTS).filter(([key]) => !isPresent(env, key)).map(([key, label]) => ({ key, label }));
  return {
    status: "configuration-inspected",
    ownerAccess: {
      accessCodePresent: ownerAccessCodeLength > 0, accessCodeLengthBucket,
      configured: ownerAccessCodeLength >= 16, minimumLength: 16,
      note: ownerAccessCodeLength >= 16 ? "Owner-protected routes have a configured access code." : "Set TITAN_ACCESS_CODE to a non-whitespace value of at least 16 characters in the server environment."
    },
    providers,
    providerSafety: {
      zeroSpendConfirmed, allowlistedProviders,
      note: "Credentials alone never enable live calls. Owner attestation is required because provider APIs do not reliably disclose billing-plan eligibility."
    },
    features: {
      huggingFace3D: {
        configured: isPresent(env, "HF_TOKEN"), freeQuotaVerified: false,
        freeQuotaClaimed: env.HF_FREE_QUOTA_VERIFIED === "true" && Number.isSafeInteger(Number(env.HF_FREE_QUOTA_REMAINING)) && Number(env.HF_FREE_QUOTA_REMAINING) > 0,
        enabled: false, note: "HF generation remains locked. Environment flags and declared counts are claims, not independent proof of free-tier quota."
      },
      tripo: { configured: isPresent(env, "TRIPO_API_KEY"), enabled: false }
    },
    missingOptional, missingFeatures,
    costPolicy: { freeTierOnly: true, paidCallsAllowed: false, liveCallsEnabled: Object.values(providers).some(item => item.enabled), defaultLiveCallsEnabled: false, liveCallOverrideAccepted: false }
  };
}

export function validateStartupEnvironment(env = process.env) {
  const rawPort = env.PORT ?? "3000";
  const port = Number(rawPort);
  const errors = [];
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push("PORT must be an integer between 1 and 65535.");
  if (isPresent(env, "CLOUDFLARE_API_TOKEN") && !isPresent(env, "CLOUDFLARE_ACCOUNT_ID")) errors.push("CLOUDFLARE_ACCOUNT_ID is required when CLOUDFLARE_API_TOKEN is configured.");
  if (isPresent(env, "CLOUDFLARE_ACCOUNT_ID") && !isPresent(env, "CLOUDFLARE_API_TOKEN")) errors.push("CLOUDFLARE_API_TOKEN is required when CLOUDFLARE_ACCOUNT_ID is configured.");
  return { ok: errors.length === 0, errors, diagnostics: inspectEnvironment(env) };
}

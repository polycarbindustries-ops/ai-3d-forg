const quotaStateByEnvironment = new WeakMap();

function readQuotaState(env) {
  const tokenConfigured = typeof env.HF_TOKEN === "string" && env.HF_TOKEN.trim().length > 0;
  const verified = env.HF_FREE_QUOTA_VERIFIED === "true";
  const configuredRemaining = Number(env.HF_FREE_QUOTA_REMAINING);
  const validRemaining = Number.isSafeInteger(configuredRemaining) && configuredRemaining >= 0;

  if (!quotaStateByEnvironment.has(env)) {
    quotaStateByEnvironment.set(env, {
      remaining: validRemaining ? configuredRemaining : 0,
      initialRemaining: validRemaining ? configuredRemaining : 0
    });
  }

  return {
    tokenConfigured,
    verified,
    validRemaining,
    remaining: quotaStateByEnvironment.get(env).remaining
  };
}

export function getHuggingFaceQuotaStatus(env = process.env) {
  const state = readQuotaState(env);
  const enabled = state.tokenConfigured && state.verified && state.validRemaining && state.remaining > 0;

  return {
    configured: state.tokenConfigured,
    freeQuotaVerified: state.verified && state.validRemaining,
    remainingCalls: state.remaining,
    enabled,
    mode: !state.tokenConfigured
      ? "missing-token"
      : !state.verified
        ? "locked-unverified-free-quota"
        : !state.validRemaining
          ? "locked-invalid-quota-count"
          : state.remaining <= 0
            ? "free-quota-exhausted"
            : "free-quota-available"
  };
}

export function reserveHuggingFaceFreeCall(env = process.env) {
  const status = getHuggingFaceQuotaStatus(env);
  if (!status.enabled) {
    const error = new Error(
      status.mode === "missing-token"
        ? "Hugging Face is not configured: add HF_TOKEN in Render."
        : status.mode === "free-quota-exhausted"
          ? "Hugging Face free quota is exhausted. No provider call was made."
          : "Hugging Face generation is locked. Verify the free-tier quota and set HF_FREE_QUOTA_VERIFIED=true with an accurate HF_FREE_QUOTA_REMAINING count before enabling."
    );
    error.code = status.mode === "missing-token" ? "HF_TOKEN_MISSING" : "HF_FREE_QUOTA_LOCKED";
    error.status = 503;
    throw error;
  }

  const state = quotaStateByEnvironment.get(env);
  state.remaining -= 1;
  return { reserved: true, remainingCalls: state.remaining };
}

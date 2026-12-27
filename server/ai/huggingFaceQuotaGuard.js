const quotaStateByEnvironment = new WeakMap();

function readQuotaState(env) {
  const tokenConfigured = typeof env.HF_TOKEN === "string" && env.HF_TOKEN.trim().length > 0;
  const configuredRemaining = Number(env.HF_FREE_QUOTA_REMAINING);
  const validRemaining = Number.isSafeInteger(configuredRemaining) && configuredRemaining >= 0;
  const claimedVerified = env.HF_FREE_QUOTA_VERIFIED === "true";

  if (!quotaStateByEnvironment.has(env)) {
    // No independent provider quota-verification source exists yet. Environment
    // flags are user claims, not proof, and can never open the generation gate.
    quotaStateByEnvironment.set(env, { remaining: 0 });
  }

  return {
    tokenConfigured,
    verified: false,
    claimedVerified,
    validRemaining,
    declaredRemaining: validRemaining ? configuredRemaining : null,
    remaining: quotaStateByEnvironment.get(env).remaining
  };
}

export function getHuggingFaceQuotaStatus(env = process.env) {
  const state = readQuotaState(env);
  return {
    configured: state.tokenConfigured,
    freeQuotaVerified: false,
    freeQuotaClaimed: state.claimedVerified && state.validRemaining && state.declaredRemaining > 0,
    declaredRemainingCalls: state.declaredRemaining,
    remainingCalls: 0,
    enabled: false,
    mode: !state.tokenConfigured
      ? "missing-token"
      : state.claimedVerified
        ? "locked-independent-verification-required"
        : "locked-unverified-free-quota"
  };
}

export function reserveHuggingFaceFreeCall(env = process.env) {
  const status = getHuggingFaceQuotaStatus(env);
  if (!status.enabled) {
    const error = new Error(
      status.mode === "missing-token"
        ? "Hugging Face is not configured. No provider call was made."
        : "Hugging Face generation remains locked because free-tier quota cannot be independently verified. Environment flags alone cannot enable provider calls."
    );
    error.code = status.mode === "missing-token" ? "HF_TOKEN_MISSING" : "HF_FREE_QUOTA_LOCKED";
    error.status = 503;
    throw error;
  }
  throw Object.assign(new Error("Hugging Face generation is fail-closed until an independent free-quota verifier is implemented."), {
    code: "HF_FREE_QUOTA_LOCKED",
    status: 503
  });
}

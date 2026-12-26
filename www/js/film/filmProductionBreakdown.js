// Task 187: Estimate production elements from scenes while marking inferred values as estimates.
export const TASK_187_POLICY = Object.freeze({
  task: 187,
  domain: "film",
  requiredFields: ["sceneId","locations","castRequirements"],
  maxPayloadBytes: 2_000_000,
  externalCallsEnabled: false,
  paidSpendAllowed: false,
  productionWritesAllowed: false
});

export function validateFilmProductionBreakdown(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["input must be an object"], normalized: null, policy: TASK_187_POLICY };
  }
  for (const key of TASK_187_POLICY.requiredFields) {
    const value = input[key];
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) errors.push(`${key} is required`);
  }
  let serialized;
  try { serialized = JSON.stringify(input); } catch { errors.push("input must be JSON-serializable"); }
  if (serialized && new TextEncoder().encode(serialized).byteLength > TASK_187_POLICY.maxPayloadBytes) errors.push("payload exceeds the 2 MB limit");
  const normalized = errors.length ? null : { ...input, task: 187, reviewRequired: true, externalCallsEnabled: false, paidSpendAllowed: false };
  return { ok: errors.length === 0, errors, normalized, policy: TASK_187_POLICY };
}

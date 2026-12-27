// Task 180: Validate bounded video-analysis jobs and explicit processing purpose.
export const TASK_180_POLICY = Object.freeze({
  task: 180,
  domain: "creative",
  requiredFields: ["assetId","analysisPurpose","durationSeconds"],
  maxPayloadBytes: 2_000_000,
  externalCallsEnabled: false,
  paidSpendAllowed: false,
  productionWritesAllowed: false
});

export function validateVideoAnalysisPipeline(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["input must be an object"], normalized: null, policy: TASK_180_POLICY };
  }
  for (const key of TASK_180_POLICY.requiredFields) {
    const value = input[key];
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) errors.push(`${key} is required`);
  }
  let serialized;
  try { serialized = JSON.stringify(input); } catch { errors.push("input must be JSON-serializable"); }
  if (serialized && new TextEncoder().encode(serialized).byteLength > TASK_180_POLICY.maxPayloadBytes) errors.push("payload exceeds the 2 MB limit");
  const normalized = errors.length ? null : { ...input, task: 180, reviewRequired: true, externalCallsEnabled: false, paidSpendAllowed: false };
  return { ok: errors.length === 0, errors, normalized, policy: TASK_180_POLICY };
}

// Task 193: Track director feedback as versioned revisions without overwriting approved source material.
export const TASK_193_POLICY = Object.freeze({
  task: 193,
  domain: "film",
  requiredFields: ["sceneId","feedback","revisionId"],
  maxPayloadBytes: 2_000_000,
  externalCallsEnabled: false,
  paidSpendAllowed: false,
  productionWritesAllowed: false
});

export function validateDirectorFeedbackRevision(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["input must be an object"], normalized: null, policy: TASK_193_POLICY };
  }
  for (const key of TASK_193_POLICY.requiredFields) {
    const value = input[key];
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) errors.push(`${key} is required`);
  }
  let serialized;
  try { serialized = JSON.stringify(input); } catch { errors.push("input must be JSON-serializable"); }
  if (serialized && new TextEncoder().encode(serialized).byteLength > TASK_193_POLICY.maxPayloadBytes) errors.push("payload exceeds the 2 MB limit");
  const normalized = errors.length ? null : { ...input, task: 193, reviewRequired: true, externalCallsEnabled: false, paidSpendAllowed: false };
  return { ok: errors.length === 0, errors, normalized, policy: TASK_193_POLICY };
}

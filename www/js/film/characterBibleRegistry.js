// Task 188: Maintain character bible entries with versioned appearance, motivations, and consent context.
export const TASK_188_POLICY = Object.freeze({
  task: 188,
  domain: "film",
  requiredFields: ["characterId","description","consentStatus"],
  maxPayloadBytes: 2_000_000,
  externalCallsEnabled: false,
  paidSpendAllowed: false,
  productionWritesAllowed: false
});

export function validateCharacterBibleRegistry(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["input must be an object"], normalized: null, policy: TASK_188_POLICY };
  }
  for (const key of TASK_188_POLICY.requiredFields) {
    const value = input[key];
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) errors.push(`${key} is required`);
  }
  let serialized;
  try { serialized = JSON.stringify(input); } catch { errors.push("input must be JSON-serializable"); }
  if (serialized && new TextEncoder().encode(serialized).byteLength > TASK_188_POLICY.maxPayloadBytes) errors.push("payload exceeds the 2 MB limit");
  const normalized = errors.length ? null : { ...input, task: 188, reviewRequired: true, externalCallsEnabled: false, paidSpendAllowed: false };
  return { ok: errors.length === 0, errors, normalized, policy: TASK_188_POLICY };
}

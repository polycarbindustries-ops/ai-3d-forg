// Task 192: Validate ordered clips, audio, transitions, duration, and edit decision metadata.
export const TASK_192_POLICY = Object.freeze({
  task: 192,
  domain: "film",
  requiredFields: ["projectId","sequence"],
  maxPayloadBytes: 2_000_000,
  externalCallsEnabled: false,
  paidSpendAllowed: false,
  productionWritesAllowed: false
});

export function validateFilmTimelineAssembly(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["input must be an object"], normalized: null, policy: TASK_192_POLICY };
  }
  for (const key of TASK_192_POLICY.requiredFields) {
    const value = input[key];
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) errors.push(`${key} is required`);
  }
  let serialized;
  try { serialized = JSON.stringify(input); } catch { errors.push("input must be JSON-serializable"); }
  if (serialized && new TextEncoder().encode(serialized).byteLength > TASK_192_POLICY.maxPayloadBytes) errors.push("payload exceeds the 2 MB limit");
  const normalized = errors.length ? null : { ...input, task: 192, reviewRequired: true, externalCallsEnabled: false, paidSpendAllowed: false };
  return { ok: errors.length === 0, errors, normalized, policy: TASK_192_POLICY };
}

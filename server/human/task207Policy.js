// Task 207: Model observed decision patterns without claiming to read minds or infer sensitive traits.
const REQUIRED_FIELDS = ["decisionContext","observedChoices","uncertaintyNotes","consentScope"];
const MAX_BYTES = 1024 * 1024;

export function validateTask207Input(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, taskId: 207, errors: ["input must be an object"] };
  }
  for (const field of REQUIRED_FIELDS) {
    if (!(field in input)) errors.push(`missing required field: ${field}`);
  }
  let serialized;
  try { serialized = JSON.stringify(input); }
  catch { errors.push("input must be JSON-serializable"); }
  if (serialized && Buffer.byteLength(serialized, "utf8") > MAX_BYTES) errors.push("input exceeds 1 MiB limit");
  if (input.externalCalls === true || input.paidSpend === true || input.productionWrites === true) {
    errors.push("external calls, paid spend, and production writes are disabled in this foundation");
  }
  return { ok: errors.length === 0, taskId: 207, errors, policy: { externalCalls: false, paidSpend: false, productionWrites: false } };
}

export const TASK_207_REQUIRED_FIELDS = Object.freeze([...REQUIRED_FIELDS]);

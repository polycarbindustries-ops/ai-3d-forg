// Task 214: Gate cross-module integration on contracts, tests, privacy review, and explicit owner approval.
const REQUIRED_FIELDS = ["moduleContracts","testEvidence","privacyReview","ownerApproval"];
const MAX_BYTES = 1024 * 1024;

export function validateTask214Input(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, taskId: 214, errors: ["input must be an object"] };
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
  return { ok: errors.length === 0, taskId: 214, errors, policy: { externalCalls: false, paidSpend: false, productionWrites: false } };
}

export const TASK_214_REQUIRED_FIELDS = Object.freeze([...REQUIRED_FIELDS]);

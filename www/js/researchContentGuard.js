const DEFAULT_MAX_BYTES = 1024 * 1024;
const MAX_ALLOWED_BYTES = 5 * 1024 * 1024;
const INJECTION_PATTERNS = [
  /\\b(ignore|disregard|override)\\s+(all\\s+)?(previous|prior|above)\\s+instructions\\b/i,
  /\\b(reveal|print|expose)\\s+(the\\s+)?(system|developer|hidden)\\s+prompt\\b/i,
  /\\b(send|upload|exfiltrate)\\s+(all\\s+)?(secrets|credentials|tokens|private\\s+data)\\b/i,
  /\\b(run|execute)\\s+(this\\s+)?(shell|terminal|javascript|python)\\s+(command|code)\\b/i
];

function reject(reason, details = {}) {
  return { accepted: false, quarantined: true, reason, ...details };
}

export function inspectResearchText(input, options = {}) {
  if (typeof input !== "string") return reject("text_input_required");
  const maxBytes = Math.min(
    Number.isSafeInteger(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : DEFAULT_MAX_BYTES,
    MAX_ALLOWED_BYTES
  );
  const bytes = new TextEncoder().encode(input);
  if (bytes.length === 0) return reject("empty_content");
  if (bytes.length > maxBytes) return reject("content_too_large", { byteLength: bytes.length, maxBytes });
  if (input.includes("\\0")) return reject("null_byte_prohibited");
  const normalized = input.normalize("NFKC").replace(/\\r\\n?/g, "\\n");
  const controlChars = [...normalized].filter(char => {
    const code = char.codePointAt(0);
    return (code < 32 && code !== 9 && code !== 10) || code === 127;
  }).length;
  if (controlChars > 0) return reject("control_characters_prohibited", { controlChars });
  const trimmed = normalized.trim();
  if (!trimmed) return reject("empty_content");
  const matches = INJECTION_PATTERNS
    .filter(pattern => pattern.test(trimmed))
    .map(pattern => pattern.source);
  return {
    accepted: true,
    quarantined: matches.length > 0,
    status: matches.length > 0 ? "needs_security_review" : "intake_only",
    content: trimmed,
    byteLength: bytes.length,
    characterCount: [...trimmed].length,
    safetySignals: matches,
    requiresHumanReview: true,
    executable: false,
    trainingEligible: false
  };
}

export function createResearchIntakeRecord({ sourceId, text, receivedAt = new Date().toISOString() } = {}, options = {}) {
  if (typeof sourceId !== "string" || !/^[a-zA-Z0-9_-]{3,80}$/.test(sourceId)) {
    return reject("invalid_source_id");
  }
  if (!Number.isFinite(Date.parse(receivedAt))) return reject("invalid_received_at");
  const inspection = inspectResearchText(text, options);
  if (!inspection.accepted) return inspection;
  return {
    accepted: true,
    sourceId,
    receivedAt: new Date(receivedAt).toISOString(),
    inspection,
    disposition: inspection.quarantined ? "quarantine" : "human_review_queue",
    trainingEligible: false
  };
}

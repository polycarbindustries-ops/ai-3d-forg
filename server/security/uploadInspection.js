import { createHash } from "node:crypto";

const MAX_UPLOAD_BYTES = 7 * 1024 * 1024;
const MIME_SIGNATURES = Object.freeze({
  "image/png": (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/jpeg": (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP"
});

function quarantine(reason, sha256 = null) {
  return Object.freeze({ accepted: false, state: "quarantined", reason, sha256, executionAllowed: false });
}

export async function inspectUploadedImage({ bytes, declaredMime, scanner, now = Date.now(), maxBytes = MAX_UPLOAD_BYTES } = {}) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) return quarantine("upload-bytes-missing");
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1024 || maxBytes > MAX_UPLOAD_BYTES) throw new TypeError("Upload size policy is invalid.");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (bytes.length > maxBytes) return quarantine("upload-size-exceeded", sha256);
  const signatureCheck = MIME_SIGNATURES[declaredMime];
  if (!signatureCheck || !signatureCheck(bytes)) return quarantine("mime-signature-mismatch", sha256);
  if (!scanner || typeof scanner.scan !== "function") return quarantine("trusted-malware-scanner-unavailable", sha256);
  let result;
  try {
    result = await scanner.scan({ bytes, sha256, mime: declaredMime, maxBytes });
  } catch {
    return quarantine("malware-scan-failed", sha256);
  }
  if (!result || result.sha256 !== sha256 || !["clean", "infected", "error"].includes(result.verdict) ||
      typeof result.engine !== "string" || !result.engine.trim() || result.engine.length > 100 ||
      typeof result.version !== "string" || !result.version.trim() || result.version.length > 80 ||
      !Number.isSafeInteger(result.scannedAt) || result.scannedAt <= 0 || result.scannedAt > now || now - result.scannedAt > 10 * 60 * 1000) {
    return quarantine("scanner-evidence-invalid-or-stale", sha256);
  }
  if (result.verdict !== "clean") return quarantine(result.verdict === "infected" ? "malware-detected" : "malware-scan-failed", sha256);
  return Object.freeze({
    accepted: true,
    state: "inspection-passed",
    reason: null,
    sha256,
    mime: declaredMime,
    bytes: bytes.length,
    scanner: Object.freeze({ engine: result.engine, version: result.version, scannedAt: result.scannedAt }),
    executionAllowed: false
  });
}

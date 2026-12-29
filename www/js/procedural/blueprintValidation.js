const SHAPES = new Set(["vehicle","house","robot","tree","table","bottle","spaceship","abstract"]);
const STYLES = new Set(["Realistic","Cartoon","Low Poly","Fantasy"]);
const QUALITIES = new Set(["Standard","High","Draft"]);
const IMAGE_TYPES = new Set(["image/png","image/jpeg","image/webp"]);

export function validateTextBlueprint(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Text blueprint must be an object.");
  const allowed = new Set(["schemaVersion","mode","prompt","shape","style","quality"]);
  if (Object.keys(input).some(key => !allowed.has(key))) throw new Error("Text blueprint contains unsupported fields.");
  if (input.schemaVersion !== 1 || input.mode !== "text") throw new Error("Unsupported text blueprint schema.");
  if (typeof input.prompt !== "string" || !input.prompt.trim() || input.prompt.length > 300) throw new Error("Text blueprint prompt must contain 1 to 300 characters.");
  if (!SHAPES.has(input.shape)) throw new Error("Text blueprint shape is not in the local geometry registry.");
  if (!STYLES.has(input.style) || !QUALITIES.has(input.quality)) throw new Error("Text blueprint style or quality is unsupported.");
  return Object.freeze({ schemaVersion: 1, mode: "text", prompt: input.prompt.trim(), shape: input.shape, style: input.style, quality: input.quality });
}

export const BLUEPRINT_PROVIDER_ALLOWLIST = Object.freeze(["groq", "gemini", "cloudflare"]);

export function parseProviderTextBlueprint(value, provider) {
  const normalizedProvider = String(provider || "").trim().toLowerCase();
  if (!BLUEPRINT_PROVIDER_ALLOWLIST.includes(normalizedProvider)) {
    throw new Error("Blueprint provider is not allowlisted.");
  }
  let candidate = value;
  if (typeof candidate === "string") {
    let trimmed = candidate.trim();
    const fence = String.fromCharCode(96).repeat(3);
    if (trimmed.startsWith(fence)) {
      trimmed = trimmed.slice(fence.length).trim();
      if (trimmed.slice(0, 4).toLowerCase() === "json") trimmed = trimmed.slice(4).trim();
      if (trimmed.endsWith(fence)) trimmed = trimmed.slice(0, -fence.length).trim();
    }
    try { candidate = JSON.parse(trimmed); }
    catch { throw new Error("Provider blueprint JSON is malformed."); }
  }
  // Provider output is untrusted data: strict schema validation rejects extra,
  // missing, oversized, or unsupported fields before any geometry is created.
  return Object.freeze({ provider: normalizedProvider, blueprint: validateTextBlueprint(candidate) });
}

export function resolveTextBlueprintOrFallback(value, provider, fallbackBlueprint) {
  try {
    const parsed = parseProviderTextBlueprint(value, provider);
    return { blueprint: parsed.blueprint, provider: parsed.provider, fallbackUsed: false, fallbackReason: null };
  } catch (error) {
    // Invalid or incomplete provider output never reaches geometry/export code.
    return {
      blueprint: validateTextBlueprint(fallbackBlueprint),
      provider: null,
      fallbackUsed: true,
      fallbackReason: String(error?.message || "Provider blueprint rejected.").slice(0, 180)
    };
  }
}

export function parseTextBlueprint(value) {
  let input = value;
  if (typeof value === "string") {
    try { input = JSON.parse(value); }
    catch { throw new Error("Text blueprint JSON is malformed."); }
  }
  return validateTextBlueprint(input);
}

export function validateImageBlueprint({ mimeType, size, width, height, maxTextureSide = 768 } = {}) {
  if (!IMAGE_TYPES.has(mimeType)) throw new Error("Image blueprint MIME type must be PNG, JPEG or WEBP.");
  if (!Number.isSafeInteger(size) || size < 1 || size > 7 * 1024 * 1024) throw new Error("Image blueprint file size must be between 1 byte and 7 MB.");
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > 12000 || height > 12000 || width * height > 40_000_000) throw new Error("Image blueprint dimensions exceed the safe decode budget.");
  if (!Number.isInteger(maxTextureSide) || maxTextureSide < 128 || maxTextureSide > 2048) throw new Error("Image blueprint texture size must be between 128 and 2048 pixels.");
  return Object.freeze({ schemaVersion: 1, mode: "image-relief", mimeType, size, width, height, maxTextureSide, providerCalls: 0 });
}

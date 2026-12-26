const INTERNAL_FIELDS = new Set([
  "selectedengine", "alternatives", "availableengines", "engine", "provider", "providerid",
  "providername", "endpoint", "modelid", "modelname", "space",
  "apibaseurl", "apikey", "token", "fallbackfrom", "fallbackreason"
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function scrubInternal(value, depth = 0) {
  if (depth > 16) return undefined;
  if (Array.isArray(value)) {
    return value.map(item => scrubInternal(item, depth + 1)).filter(item => item !== undefined);
  }
  if (!isRecord(value)) return value;
  const output = {};
  for (const [key, item] of Object.entries(value)) {
    if (INTERNAL_FIELDS.has(key.toLowerCase())) continue;
    const safeValue = scrubInternal(item, depth + 1);
    if (safeValue !== undefined) output[key] = safeValue;
  }
  return output;
}

export function toPublicAgentPlan(plan) {
  if (!isRecord(plan)) {
    return { success: false, status: "unavailable", message: "A design plan could not be created." };
  }
  const generationAvailable = Boolean(
    isRecord(plan.selectedEngine) &&
    typeof plan.selectedEngine.endpoint === "string" &&
    plan.selectedEngine.endpoint.length > 0
  );
  const safe = scrubInternal(plan);
  safe.generationAvailable = generationAvailable;
  safe.note = "The plan combines prompt analysis, design planning and available research evidence. Generation is handled securely by TITAN.";
  if (isRecord(safe.research) && safe.research.error) {
    safe.research.error = "Some research sources could not be checked.";
  }
  if (safe.status === "engine-unavailable") safe.status = "planned";
  return safe;
}

export function toPublicGenerationResult(result) {
  if (!isRecord(result) || result.success !== true ||
      typeof result.modelUrl !== "string" || !result.modelUrl.startsWith("https://")) {
    return { success: false, error: "3D generation could not be completed." };
  }
  const output = {
    success: true,
    modelUrl: result.modelUrl,
    textured: Boolean(result.textured),
    format: typeof result.format === "string" ? result.format : "glb",
    fallbackUsed: Boolean(result.fallbackUsed)
  };
  if (output.fallbackUsed) {
    output.message = "A compatible generation path was selected automatically.";
  }
  return output;
}

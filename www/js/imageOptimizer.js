const PRESETS = Object.freeze({
  original: null,
  balanced: 1536,
  lightweight: 1024
});

export function getImageOptimizationPreset(mode = "balanced") {
  return Object.prototype.hasOwnProperty.call(PRESETS, mode)
    ? PRESETS[mode]
    : PRESETS.balanced;
}

export function getOptimizedDimensions(width, height, maxDimension) {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0)) {
    throw new TypeError("Image dimensions must be positive numbers.");
  }

  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const longestSide = Math.max(width, height);
  if (longestSide <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const scale = maxDimension / longestSide;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

export async function prepareImageFor3D(file, mode = "balanced") {
  if (!file || typeof file.size !== "number" || typeof file.type !== "string") {
    throw new TypeError("A valid image file is required.");
  }

  const maxDimension = getImageOptimizationPreset(mode);
  const unchanged = {
    file,
    optimized: false,
    originalBytes: file.size,
    preparedBytes: file.size,
    note: "Original image kept."
  };

  if (!maxDimension || typeof globalThis.createImageBitmap !== "function" ||
      typeof globalThis.document?.createElement !== "function" ||
      typeof globalThis.File !== "function") {
    return unchanged;
  }

  let bitmap;
  try {
    bitmap = await globalThis.createImageBitmap(file);
    const dimensions = getOptimizedDimensions(bitmap.width, bitmap.height, maxDimension);

    // Avoid spending device CPU on already-small images.
    if (dimensions.width === bitmap.width && dimensions.height === bitmap.height &&
        file.size <= 1.5 * 1024 * 1024) {
      return unchanged;
    }

    const canvas = globalThis.document.createElement("canvas");
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const context = canvas.getContext("2d");
    if (!context) return unchanged;

    context.drawImage(bitmap, 0, 0, dimensions.width, dimensions.height);
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, "image/webp", 0.86);
    });

    if (!blob || blob.size >= file.size) return unchanged;

    const optimizedFile = new globalThis.File(
      [blob],
      file.name.replace(/\.[^.]+$/, "") + ".webp",
      { type: "image/webp", lastModified: file.lastModified || Date.now() }
    );

    return {
      file: optimizedFile,
      optimized: true,
      originalBytes: file.size,
      preparedBytes: optimizedFile.size,
      width: dimensions.width,
      height: dimensions.height,
      note: "Image resized and compressed locally before upload."
    };
  } catch {
    // Optimization is optional: never block generation when a browser codec fails.
    return unchanged;
  } finally {
    bitmap?.close?.();
  }
}

export function validateVideoFrameDimensions(width, height, { minSide = 64, maxSide = 768 } = {}) {
  const w = Number(width), h = Number(height);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < minSide || h < minSide) {
    throw new Error("Video frame resolution is too small or unavailable.");
  }
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(minSide, Math.round(w * scale)), height: Math.max(minSide, Math.round(h * scale)) };
}

export function getVideoFrameSampleTimes(duration, ratios = [0.2, 0.5, 0.8]) {
  const seconds = Number(duration);
  if (!Number.isFinite(seconds) || seconds <= 0.1) throw new Error("Video duration is unavailable.");
  const end = Math.max(0, seconds - Math.min(0.05, seconds / 10));
  return ratios.map(ratio => Math.max(0, Math.min(end, seconds * Math.max(0, Math.min(1, Number(ratio) || 0)))));
}

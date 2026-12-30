export const JUNGLE_LUDO_PERFORMANCE_BUDGET = Object.freeze({
  targetFps: 30,
  frameBudgetMs: 1000 / 30,
  lowEndPixelRatioCap: 1,
  lowEndShadows: false,
  lowEndFireflyCount: 12,
  maxGlbBytesPerAsset: 512 * 1024,
  maxGlbTotalBytes: 1024 * 1024,
  maxEstimatedDecodedBytes: 8 * 1024 * 1024
});

export function validateJungleLudoAssetBudget(assets, budget = JUNGLE_LUDO_PERFORMANCE_BUDGET) {
  if (!Array.isArray(assets) || !budget || !Number.isFinite(budget.maxGlbBytesPerAsset) ||
      !Number.isFinite(budget.maxGlbTotalBytes) || !Number.isFinite(budget.maxEstimatedDecodedBytes)) {
    throw new TypeError("Asset entries and a valid performance budget are required");
  }
  const normalized = assets.map(asset => ({ name: String(asset?.name ?? ""), bytes: asset?.bytes }));
  const invalid = normalized.filter(asset => !asset.name || !Number.isSafeInteger(asset.bytes) || asset.bytes < 0);
  if (invalid.length) throw new TypeError("Asset entries require a name and non-negative integer byte size");
  const totalBytes = normalized.reduce((sum, asset) => sum + asset.bytes, 0);
  const estimatedDecodedBytes = totalBytes * 8;
  const overLimit = normalized.filter(asset => asset.bytes > budget.maxGlbBytesPerAsset).map(asset => asset.name);
  return Object.freeze({
    ok: overLimit.length === 0 && totalBytes <= budget.maxGlbTotalBytes &&
      estimatedDecodedBytes <= budget.maxEstimatedDecodedBytes,
    assetCount: normalized.length, totalBytes, estimatedDecodedBytes, overLimit,
    maxGlbBytesPerAsset: budget.maxGlbBytesPerAsset,
    maxGlbTotalBytes: budget.maxGlbTotalBytes,
    maxEstimatedDecodedBytes: budget.maxEstimatedDecodedBytes
  });
}

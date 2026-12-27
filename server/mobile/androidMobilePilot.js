const APP_ID = /^[a-z][a-z0-9_]*(?:\\.[a-z][a-z0-9_]*)+$/;
const ASSET_PATH = /^(?:\\.\\/|[A-Za-z0-9_-])/;

export function validateMobileBuildConfig(config = {}) {
  const issues = [];
  if (typeof config.appId !== "string" || !APP_ID.test(config.appId)) issues.push("INVALID_APP_ID");
  if (typeof config.appName !== "string" || !config.appName.trim() || config.appName.length > 50) issues.push("INVALID_APP_NAME");
  if (config.webDir !== "dist") issues.push("WEB_DIR_MUST_BE_DIST");
  if (config.server?.androidScheme !== "https") issues.push("ANDROID_SCHEME_MUST_BE_HTTPS");
  if (config.android?.allowMixedContent !== false) issues.push("MIXED_CONTENT_MUST_BE_DISABLED");
  return { ok: issues.length === 0, issues };
}

export function validateMobileAssetBase(base) {
  return { ok: base === "./", issues: base === "./" ? [] : ["ANDROID_ASSET_BASE_MUST_BE_RELATIVE"] };
}

export function inspectHtmlAssetReferences(html) {
  if (typeof html !== "string") throw new Error("HTML input must be a string");
  const refs = [...html.matchAll(/(?:src|href)\\s*=\\s*["']([^"'#]+)["']/gi)].map(match => match[1]);
  const issues = [];
  for (const ref of refs) {
    if (/^(?:https?:)?\\/\\//i.test(ref) || /^data:/i.test(ref)) continue;
    if (ref.startsWith("/") || ref.includes("\\\\") || ref.split("/").includes("..")) issues.push("UNSAFE_ASSET_REFERENCE:" + ref);
    else if (!ASSET_PATH.test(ref)) issues.push("INVALID_ASSET_REFERENCE:" + ref);
  }
  return { ok: issues.length === 0, refs, issues };
}

export function createAndroidPilotReport({ config, assetBase, html, distFiles = [] } = {}) {
  const configCheck = validateMobileBuildConfig(config);
  const baseCheck = validateMobileAssetBase(assetBase);
  const htmlCheck = inspectHtmlAssetReferences(html);
  const missing = ["index.html"].filter(file => !distFiles.includes(file));
  const issues = [...configCheck.issues, ...baseCheck.issues, ...htmlCheck.issues, ...missing.map(x => "MISSING_DIST_FILE:" + x)];
  return {
    mode: "LOCAL_ANDROID_WEB_SMOKE_CHECK",
    ok: issues.length === 0,
    issues,
    checks: { config: configCheck.ok, relativeAssetBase: baseCheck.ok, htmlReferences: htmlCheck.ok, distIndex: missing.length === 0 },
    deviceInstallVerified: false,
    apkBuilt: false,
    paidResourcesUsed: false
  };
}

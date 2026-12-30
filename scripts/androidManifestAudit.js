import policy from "../config/android-manifest-policy.json" with { type: "json" };

export function auditAndroidManifest(xml, configuredPolicy = policy) {
  if (typeof xml !== "string" || !xml.trim()) throw new TypeError("Android manifest XML is required");
  const permissions = [...xml.matchAll(/<uses-permission\b[^>]*\bandroid:name=["']([^"']+)["'][^>]*\/?\s*>/g)]
    .map(match => match[1]);
  const duplicates = permissions.filter((permission, index) => permissions.indexOf(permission) !== index);
  const unique = [...new Set(permissions)];
  const allowed = new Set([
    ...(configuredPolicy.requiredPermissions || []),
    ...(configuredPolicy.allowedOptionalPermissions || [])
  ]);
  const forbidden = new Set(configuredPolicy.forbiddenPermissions || []);
  const missingRequired = (configuredPolicy.requiredPermissions || []).filter(permission => !unique.includes(permission));
  const forbiddenFound = unique.filter(permission => forbidden.has(permission));
  const unexpected = unique.filter(permission => !allowed.has(permission));
  const cleartextEnabled = /android:usesCleartextTraffic=["']true["']/i.test(xml);
  return Object.freeze({
    ok: missingRequired.length === 0 && forbiddenFound.length === 0 &&
      unexpected.length === 0 && duplicates.length === 0 && !cleartextEnabled,
    permissions: unique, missingRequired, forbiddenFound, unexpected, duplicates, cleartextEnabled
  });
}

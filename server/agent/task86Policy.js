const DENIED = new Set(["deploy","production-write","manage-secrets","billing","change-permissions"]);
export function authorizeCapability(input = {}) {
 const { capability, granted } = input;
 const ok = typeof capability==="string" && !DENIED.has(capability) && Array.isArray(granted) && granted.includes(capability);
 return { ok, capability:ok ? capability : null, reason:ok ? null : "capability-not-granted-or-forbidden" };
}
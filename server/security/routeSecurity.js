import { createRuntimeAuth } from "./runtimeAuth.js";
import { createControlPlane } from "./controlPlane.js";

export const ROUTE_SCOPES = Object.freeze({
  agentPlan: Object.freeze({ action: "agent.plan", resource: "agent", operation: "execute" }),
  modelGenerate: Object.freeze({ action: "model.generate", resource: "3d-models", operation: "create" }),
  modelDownload: Object.freeze({ action: "model.download", resource: "3d-models", operation: "read" }),
  marketResearch: Object.freeze({ action: "market.research", resource: "market-intelligence", operation: "execute" })
});

export function createRouteSecurity({ env = process.env, clock, revocationStore, governanceStore, executionCoordinator, usageMeter, providerHealthMonitor, rateLimiter } = {}) {
  let runtime = null;
  let control = null;
  let configurationError = null;

  try {
    if (env.TITAN_REQUIRE_DURABLE_GOVERNANCE === "true" && !governanceStore) {
      throw new Error("Durable governance is required but no persistent store was injected.");
    }
    if (env.TITAN_REQUIRE_DISTRIBUTED_EXECUTION === "true" && !executionCoordinator) {
      throw new Error("Distributed execution coordination is required but unavailable.");
    }
    if (env.TITAN_REQUIRE_DISTRIBUTED_RATE_LIMITS === "true" && !rateLimiter) {
      throw new Error("Distributed rate limiting is required but unavailable.");
    }
    runtime = createRuntimeAuth(env, {
      ...(clock ? { clock } : {}),
      ...(revocationStore ? { revocationStore } : {})
    });
    control = createControlPlane({
      ownerSubject: runtime.ownerSubject,
      authenticate: runtime.authenticate,
      ...(clock ? { clock } : {}),
      ...(governanceStore ? { store: governanceStore } : {}),
      ...(executionCoordinator ? { executionCoordinator } : {})
    });
  } catch (error) {
    configurationError = error instanceof Error ? error.message : "Invalid authentication configuration.";
  }

  function requestContext(req) {
    return { headers: { authorization: req?.headers?.authorization } };
  }

  async function requireOwner(req, routeKey = "admin") {
    if (!runtime || !control) {
      return { allowed: false, statusCode: 503, reason: "authentication-not-configured" };
    }
    if (rateLimiter) {
      const remote = String(req?.socket?.remoteAddress || "unknown").slice(0, 96);
      try {
        const edge = await rateLimiter.consume({ key: `ip:${remote}`, maxRequests: 120, windowMs: 60_000 });
        if (!edge.allowed) return { allowed: false, statusCode: 429, reason: "request-rate-limit-exceeded", retryAfterMs: edge.retryAfterMs };
      } catch {
        return { allowed: false, statusCode: 503, reason: "rate-limit-service-unavailable" };
      }
    }
    const principal = await runtime.authenticate(requestContext(req));
    if (!principal) {
      return { allowed: false, statusCode: 401, reason: "authentication-required" };
    }
    if (principal.subject !== runtime.ownerSubject) {
      return { allowed: false, statusCode: 403, reason: "owner-authority-required" };
    }
    if (rateLimiter) {
      const policy = routeKey === "modelGenerate" ? 8 : routeKey === "agentPlan" ? 30 : routeKey === "modelDownload" ? 120 : 60;
      try {
        const result = await rateLimiter.consume({ key: `owner:${principal.subject}:${routeKey}`, maxRequests: policy, windowMs: 60_000 });
        if (!result.allowed) return { allowed: false, statusCode: 429, reason: "owner-rate-limit-exceeded", retryAfterMs: result.retryAfterMs };
      } catch {
        return { allowed: false, statusCode: 503, reason: "rate-limit-service-unavailable" };
      }
    }
    return { allowed: true, principal, context: requestContext(req) };
  }

  async function beginAction(req, routeKey) {
    const owner = await requireOwner(req, routeKey);
    if (!owner.allowed) return owner;
    const scope = ROUTE_SCOPES[routeKey];
    if (!scope) return { allowed: false, statusCode: 404, reason: "unknown-protected-route" };
    const execution = await control.beginAction(owner.context, scope);
    if (!execution.allowed) {
      const statusCode =
        execution.reason === "emergency-stop-active" ? 423 :
        execution.reason === "authentication-required" ? 401 :
        execution.reason === "execution-capacity-exceeded" ? 429 : 403;
      return { ...execution, statusCode };
    }
    return execution;
  }

  async function revokeCurrentSession(req) {
    if (!runtime || !control) {
      return { allowed: false, statusCode: 503, reason: "authentication-not-configured" };
    }
    if (!runtime.revocationEnabled || !revocationStore) {
      return { allowed: false, statusCode: 503, reason: "durable-revocation-not-configured" };
    }
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    try {
      await revocationStore.revoke(owner.principal.tokenId, owner.principal.expiresAt);
      return { allowed: true, statusCode: 200 };
    } catch {
      return { allowed: false, statusCode: 503, reason: "revocation-store-unavailable" };
    }
  }

  async function grantPermission(req, routeKey, ttlMs) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    const scope = ROUTE_SCOPES[routeKey];
    if (!scope) return { allowed: false, statusCode: 400, reason: "unsupported-permission-scope" };
    const result = await control.grantPermission(owner.context, scope, ttlMs);
    return { ...result, statusCode: result.allowed ? 201 : 400 };
  }

  async function revokePermission(req, grantId) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    const result = await control.revokePermission(owner.context, grantId);
    return { ...result, statusCode: result.allowed ? 200 : 404 };
  }

  async function emergencyStop(req, reason) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    const result = await control.emergencyStop(owner.context, reason);
    return { ...result, statusCode: result.allowed ? 200 : 400 };
  }

  async function resetEmergencyStop(req, acknowledged) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    const result = await control.resetEmergencyStop(owner.context, acknowledged);
    return { ...result, statusCode: result.allowed ? 200 : 409 };
  }

  async function getOwnerStatus(req) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    return { allowed: true, statusCode: 200, status: await control.getStatus(), revocationEnabled: runtime.revocationEnabled };
  }

  async function setProviderBudget(req, input) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    if (!usageMeter) return { allowed: false, statusCode: 503, reason: "provider-usage-database-not-configured" };
    try {
      const budget = await usageMeter.setBudget(input);
      await control.auditOwnerAction(owner.context, "provider-budget.updated", { providerId: input.providerId, enabled: input.enabled === true, maxRequests: input.maxRequests, maxTokens: input.maxTokens, maxCostMicroUsd: input.maxCostMicroUsd });
      return { allowed: true, statusCode: 200, budget };
    } catch { return { allowed: false, statusCode: 400, reason: "provider-budget-invalid-or-database-unavailable" }; }
  }

  async function getStaleProviderReservations(req, providerId, olderThanMs) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    if (!usageMeter) return { allowed: false, statusCode: 503, reason: "provider-usage-database-not-configured" };
    try { return { allowed: true, statusCode: 200, reservations: await usageMeter.getStaleReservations(providerId, olderThanMs) }; }
    catch { return { allowed: false, statusCode: 400, reason: "stale-reservation-query-invalid-or-unavailable" }; }
  }

  async function getProviderUsage(req, providerId) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    if (!usageMeter) return { allowed: false, statusCode: 503, reason: "provider-usage-database-not-configured" };
    try { return { allowed: true, statusCode: 200, usage: await usageMeter.getUsage(providerId) }; }
    catch { return { allowed: false, statusCode: 503, reason: "provider-usage-unavailable" }; }
  }


  async function getProviderHealth(req) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    if (!providerHealthMonitor || typeof providerHealthMonitor.getStatus !== "function") return { allowed: false, statusCode: 503, reason: "provider-health-monitor-not-configured" };
    try { return { allowed: true, statusCode: 200, providers: providerHealthMonitor.getStatus() }; }
    catch { return { allowed: false, statusCode: 503, reason: "provider-health-unavailable" }; }
  }

  async function checkProviderHealth(req, providerIds) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    if (!providerHealthMonitor || typeof providerHealthMonitor.runChecks !== "function") return { allowed: false, statusCode: 503, reason: "provider-health-monitor-not-configured" };
    if (providerIds !== undefined && (!Array.isArray(providerIds) || providerIds.length > 20 || providerIds.some(id => typeof id !== "string" || id.length > 64))) return { allowed: false, statusCode: 400, reason: "provider-health-selection-invalid" };
    try {
      const results = await providerHealthMonitor.runChecks(providerIds === undefined ? {} : { providerIds });
      await control.auditOwnerAction(owner.context, "provider-health.checked", { providerIds: results.map(item => item.providerId), count: results.length });
      return { allowed: true, statusCode: 200, providers: results };
    } catch { return { allowed: false, statusCode: 400, reason: "provider-health-check-invalid-or-unavailable" }; }
  }

  async function getOwnerAudit(req) {
    const owner = await requireOwner(req);
    if (!owner.allowed) return owner;
    return { allowed: true, statusCode: 200, audit: await control.getAuditLog() };
  }

  return Object.freeze({
    isConfigured: () => Boolean(runtime && control),
    configurationError: () => configurationError,
    requireOwner,
    beginAction,
    revokeCurrentSession,
    grantPermission,
    revokePermission,
    emergencyStop,
    resetEmergencyStop,
    getOwnerStatus,
    getProviderUsage,
    getProviderHealth,
    checkProviderHealth,
    getStaleProviderReservations,
    setProviderBudget,
    getOwnerAudit
  });
}

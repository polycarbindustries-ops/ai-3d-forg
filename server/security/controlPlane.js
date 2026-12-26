import { randomUUID } from "node:crypto";

const DEFAULT_MAX_GRANT_MS = 24 * 60 * 60 * 1000;
function requireText(value, label) {
  if (typeof value !== "string" || !value.trim() || value.trim() === "*") throw new TypeError(`${label} must be a non-empty exact value.`);
  return value.trim();
}
function normalizeScope(scope = {}) {
  return Object.freeze({
    action: requireText(scope.action, "scope.action"),
    resource: requireText(scope.resource, "scope.resource"),
    operation: requireText(scope.operation, "scope.operation")
  });
}

export function createMemoryGovernanceStore() {
  const grants = new Map(), audit = [];
  let stop = { stopped: false, reason: null, stoppedAt: null };
  return Object.freeze({
    async createGrant(grant) { grants.set(grant.id, { ...grant, revokedAt: null }); },
    async revokeGrant(id, at) {
      const item = grants.get(id);
      if (!item || item.revokedAt !== null) return false;
      item.revokedAt = at; return true;
    },
    async findActiveGrant(scope, now, owner) {
      return [...grants.values()].find(g => g.revokedAt === null && g.expiresAt > now &&
        g.action === scope.action && g.resource === scope.resource &&
        g.operation === scope.operation && g.issuedBy === owner) || null;
    },
    async countGrants() { return grants.size; },
    async appendAudit(entry) { audit.push({ ...entry }); },
    async listAudit() { return audit.map(x => ({ ...x })); },
    async getEmergencyStop() { return { ...stop }; },
    async setEmergencyStop(next) { stop = { ...next }; }
  });
}

export function assertGovernanceStore(store) {
  const methods = ["createGrant","revokeGrant","findActiveGrant","countGrants","appendAudit","listAudit","getEmergencyStop","setEmergencyStop"];
  if (!store || methods.some(name => typeof store[name] !== "function")) throw new TypeError("A complete governance store adapter is required.");
  return store;
}

export function createControlPlane({ ownerSubject, authenticate, clock = () => Date.now(),
  maxGrantMs = DEFAULT_MAX_GRANT_MS, store = createMemoryGovernanceStore(), executionCoordinator = null } = {}) {
  const configuredOwner = requireText(ownerSubject, "ownerSubject");
  if (typeof authenticate !== "function") throw new TypeError("A trusted authenticate(context) adapter is required.");
  if (!Number.isFinite(maxGrantMs) || maxGrantMs <= 0) throw new TypeError("maxGrantMs must be positive.");
  assertGovernanceStore(store);
  const active = new Map();
  let localEmergencyStopped = false;

  async function appendAudit(type, details = {}) {
    await store.appendAudit({ id: randomUUID(), at: clock(), type, ...details });
  }
  async function principalFor(context) {
    try {
      const p = await authenticate(context);
      if (!p || p.authenticated !== true || typeof p.subject !== "string" || !p.subject.trim()) return null;
      return Object.freeze({ subject: p.subject.trim(), authenticated: true });
    } catch { return null; }
  }
  async function requireOwner(context, eventName) {
    const p = await principalFor(context);
    if (!p || p.subject !== configuredOwner) {
      await appendAudit("authorization.denied", { event: eventName, reason: "owner-authentication-required" });
      return null;
    }
    return p;
  }
  async function grantPermission(context, input, ttlMs) {
    const owner = await requireOwner(context, "permission.grant");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };
    let scope;
    try { scope = normalizeScope(input); }
    catch (error) { await appendAudit("permission.grant-denied", { reason: "invalid-scope" }); return { allowed: false, reason: error.message }; }
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > maxGrantMs) {
      await appendAudit("permission.grant-denied", { reason: "invalid-expiry", scope });
      return { allowed: false, reason: "Grant expiry must be positive and within the configured maximum." };
    }
    const issuedAt = clock();
    const grant = Object.freeze({ id: randomUUID(), ...scope, issuedBy: owner.subject, issuedAt, expiresAt: issuedAt + ttlMs });
    await store.createGrant(grant);
    await appendAudit("permission.granted", { grantId: grant.id, scope, expiresAt: grant.expiresAt });
    return { allowed: true, grant: { ...grant } };
  }
  async function revokePermission(context, grantId) {
    const owner = await requireOwner(context, "permission.revoke");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };
    const changed = await store.revokeGrant(grantId, clock());
    if (!changed) return { allowed: false, reason: "grant-not-found-or-already-revoked" };
    await appendAudit("permission.revoked", { grantId, revokedBy: owner.subject });
    return { allowed: true };
  }
  async function authorize(context, request = {}) {
    const stop = await store.getEmergencyStop();
    if (localEmergencyStopped || stop.stopped) {
      await appendAudit("authorization.denied", { reason: "emergency-stop-active" });
      return { allowed: false, reason: "emergency-stop-active" };
    }
    let scope;
    try { scope = normalizeScope(request); }
    catch { await appendAudit("authorization.denied", { reason: "invalid-request-scope" }); return { allowed: false, reason: "invalid-request-scope" }; }
    const principal = await principalFor(context);
    if (!principal) {
      await appendAudit("authorization.denied", { reason: "authentication-required", scope });
      return { allowed: false, reason: "authentication-required" };
    }
    const match = await store.findActiveGrant(scope, clock(), configuredOwner);
    if (!match) {
      await appendAudit("authorization.denied", { reason: "no-active-matching-permission", subject: principal.subject, scope });
      return { allowed: false, reason: "no-active-matching-permission" };
    }
    await appendAudit("authorization.allowed", { subject: principal.subject, grantId: match.id, scope });
    return { allowed: true, grantId: match.id };
  }
  async function beginAction(context, request) {
    const decision = await authorize(context, request);
    if (!decision.allowed) return decision;
    let id;
    if (executionCoordinator) {
      const admission = await executionCoordinator.admit({ grantId: decision.grantId, now: clock() });
      if (!admission.allowed) return admission;
      id = admission.executionId;
    } else {
      if ((await store.getEmergencyStop()).stopped) return { allowed: false, reason: "emergency-stop-active" };
      id = randomUUID();
    }
    const controller = new AbortController();
    active.set(id, controller);
    await appendAudit("execution.started", { executionId: id, grantId: decision.grantId });
    let finished = false;
    let monitor = null;
    if (executionCoordinator) {
      monitor = setInterval(() => {
        executionCoordinator.heartbeat(id).then(alive => alive ? executionCoordinator.isCancellationRequested(id) : true).then(cancelled => {
          if (cancelled && !controller.signal.aborted) controller.abort(new Error("TITAN distributed Emergency Stop activated."));
        }).catch(() => {
          if (!controller.signal.aborted) controller.abort(new Error("TITAN execution coordination unavailable."));
        });
      }, 1500);
      monitor.unref?.();
    }
    return { allowed: true, executionId: id, signal: controller.signal, finish() {
      if (finished) return;
      finished = true;
      if (monitor) clearInterval(monitor);
      active.delete(id);
      if (executionCoordinator) void executionCoordinator.finish(id, controller.signal.aborted ? "cancelled" : "finished").catch(() => {});
      void appendAudit("execution.finished", { executionId: id });
    }};
  }
  async function emergencyStop(context, reason = "Owner emergency stop") {
    const owner = await requireOwner(context, "emergency-stop.activate");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };
    const stopReason = String(reason).slice(0, 240), stoppedAt = clock();
    localEmergencyStopped = true;
    let abortRequests = 0;
    const abortedIds = [];
    for (const [executionId, controller] of active) if (!controller.signal.aborted) {
      controller.abort(new Error("TITAN emergency stop activated."));
      abortRequests++; abortedIds.push(executionId);
    }
    if (executionCoordinator) await executionCoordinator.activateStop(stopReason, stoppedAt);
    else await store.setEmergencyStop({ stopped: true, reason: stopReason, stoppedAt });
    for (const executionId of abortedIds) await appendAudit("execution.abort-requested", { executionId });
    await appendAudit("emergency-stop.activated", { by: owner.subject, reason: stopReason });
    return { allowed: true, stopped: true, abortRequests };
  }
  async function resetEmergencyStop(context, acknowledged = false) {
    const owner = await requireOwner(context, "emergency-stop.reset");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };
    if (acknowledged !== true) {
      await appendAudit("emergency-stop.reset-denied", { reason: "explicit-acknowledgement-required" });
      return { allowed: false, reason: "explicit-owner-acknowledgement-required" };
    }
    if (active.size > 0) return { allowed: false, reason: "active-executions-must-finish-before-reset" };
    const previous = await store.getEmergencyStop();
    if (executionCoordinator) {
      const reset = await executionCoordinator.resetStop();
      if (!reset.allowed) return reset;
    } else {
      await store.setEmergencyStop({ stopped: false, reason: null, stoppedAt: null });
    }
    await appendAudit("emergency-stop.reset", { by: owner.subject, previousReason: previous.reason });
    localEmergencyStopped = false;
    return { allowed: true, stopped: false };
  }
  async function auditOwnerAction(context, type, details = {}) {
    const owner = await requireOwner(context, type);
    if (!owner) return false;
    await appendAudit(type, { by: owner.subject, ...details });
    return true;
  }
  async function getStatus() {
    const stop = await store.getEmergencyStop();
    return Object.freeze({ emergencyStopped: localEmergencyStopped || stop.stopped, stopReason: stop.reason, stoppedAt: stop.stoppedAt,
      activeExecutions: active.size, permissionCount: await store.countGrants() });
  }
  return Object.freeze({ grantPermission, revokePermission, authorize, beginAction, emergencyStop,
    resetEmergencyStop, getStatus, auditOwnerAction, getAuditLog: () => store.listAudit() });
}

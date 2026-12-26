/**
 * TITAN BRAIN V50 control-plane foundation.
 *
 * IMPORTANT:
 * - authenticate MUST be supplied by a trusted adapter that verifies a signed
 *   session/token. Never derive identity from request JSON, query strings, or
 *   caller-controlled headers.
 * - This module is not wired into production routes in this task.
 * - State and audit entries are in-memory and reset on process restart.
 */

import { randomUUID } from "node:crypto";

const DEFAULT_MAX_GRANT_MS = 24 * 60 * 60 * 1000;

function requireText(value, label) {
  if (typeof value !== "string" || !value.trim() || value.trim() === "*") {
    throw new TypeError(`${label} must be a non-empty exact value.`);
  }
  return value.trim();
}

export function createControlPlane({
  ownerSubject,
  authenticate,
  clock = () => Date.now(),
  maxGrantMs = DEFAULT_MAX_GRANT_MS
} = {}) {
  const configuredOwner = requireText(ownerSubject, "ownerSubject");

  if (typeof authenticate !== "function") {
    throw new TypeError("A trusted authenticate(context) adapter is required.");
  }
  if (!Number.isFinite(maxGrantMs) || maxGrantMs <= 0) {
    throw new TypeError("maxGrantMs must be a positive finite number.");
  }

  let stopped = false;
  let stopReason = null;
  let stoppedAt = null;
  const grants = new Map();
  const active = new Map();
  const audit = [];

  function appendAudit(type, details = {}) {
    audit.push(Object.freeze({
      id: randomUUID(),
      at: clock(),
      type,
      ...details
    }));
  }

  async function principalFor(context) {
    try {
      const principal = await authenticate(context);
      if (
        !principal ||
        principal.authenticated !== true ||
        typeof principal.subject !== "string" ||
        !principal.subject.trim()
      ) return null;
      return Object.freeze({
        subject: principal.subject.trim(),
        authenticated: true
      });
    } catch {
      return null;
    }
  }

  async function requireOwner(context, eventName) {
    const principal = await principalFor(context);
    if (!principal || principal.subject !== configuredOwner) {
      appendAudit("authorization.denied", {
        event: eventName,
        reason: "owner-authentication-required"
      });
      return null;
    }
    return principal;
  }

  function normalizeScope(scope = {}) {
    return Object.freeze({
      action: requireText(scope.action, "scope.action"),
      resource: requireText(scope.resource, "scope.resource"),
      operation: requireText(scope.operation, "scope.operation")
    });
  }

  async function grantPermission(context, scopeInput, ttlMs) {
    const owner = await requireOwner(context, "permission.grant");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };

    let scope;
    try {
      scope = normalizeScope(scopeInput);
    } catch (error) {
      appendAudit("permission.grant-denied", { reason: "invalid-scope" });
      return { allowed: false, reason: error.message };
    }

    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > maxGrantMs) {
      appendAudit("permission.grant-denied", { reason: "invalid-expiry", scope });
      return { allowed: false, reason: "Grant expiry must be positive and within the configured maximum." };
    }

    const issuedAt = clock();
    const grant = Object.freeze({
      id: randomUUID(),
      ...scope,
      issuedBy: owner.subject,
      issuedAt,
      expiresAt: issuedAt + ttlMs
    });
    grants.set(grant.id, { ...grant, revokedAt: null });
    appendAudit("permission.granted", { grantId: grant.id, scope, expiresAt: grant.expiresAt });
    return { allowed: true, grant: { ...grant } };
  }

  async function revokePermission(context, grantId) {
    const owner = await requireOwner(context, "permission.revoke");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };

    const grant = grants.get(grantId);
    if (!grant || grant.revokedAt !== null) {
      return { allowed: false, reason: "grant-not-found-or-already-revoked" };
    }
    grant.revokedAt = clock();
    appendAudit("permission.revoked", { grantId, revokedBy: owner.subject });
    return { allowed: true };
  }

  async function authorize(context, request = {}) {
    if (stopped) {
      appendAudit("authorization.denied", { reason: "emergency-stop-active" });
      return { allowed: false, reason: "emergency-stop-active" };
    }

    let scope;
    try {
      scope = normalizeScope(request);
    } catch {
      appendAudit("authorization.denied", { reason: "invalid-request-scope" });
      return { allowed: false, reason: "invalid-request-scope" };
    }

    const principal = await principalFor(context);
    if (!principal) {
      appendAudit("authorization.denied", { reason: "authentication-required", scope });
      return { allowed: false, reason: "authentication-required" };
    }

    const now = clock();
    const match = [...grants.values()].find((grant) =>
      grant.revokedAt === null &&
      grant.expiresAt > now &&
      grant.action === scope.action &&
      grant.resource === scope.resource &&
      grant.operation === scope.operation &&
      grant.issuedBy === configuredOwner
    );

    if (!match) {
      appendAudit("authorization.denied", {
        reason: "no-active-matching-permission",
        subject: principal.subject,
        scope
      });
      return { allowed: false, reason: "no-active-matching-permission" };
    }

    appendAudit("authorization.allowed", {
      subject: principal.subject,
      grantId: match.id,
      scope
    });
    return { allowed: true, grantId: match.id };
  }

  async function beginAction(context, request) {
    const decision = await authorize(context, request);
    if (!decision.allowed) return decision;

    // No await occurs between this check and registration, so stop cannot
    // interleave in the same event-loop turn.
    if (stopped) return { allowed: false, reason: "emergency-stop-active" };

    const id = randomUUID();
    const controller = new AbortController();
    active.set(id, controller);
    appendAudit("execution.started", { executionId: id, grantId: decision.grantId });

    let finished = false;
    return {
      allowed: true,
      executionId: id,
      signal: controller.signal,
      finish() {
        if (finished) return;
        finished = true;
        active.delete(id);
        appendAudit("execution.finished", { executionId: id });
      }
    };
  }

  async function emergencyStop(context, reason = "Owner emergency stop") {
    const owner = await requireOwner(context, "emergency-stop.activate");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };

    stopped = true;
    stopReason = String(reason).slice(0, 240);
    stoppedAt = clock();

    let abortRequests = 0;
    for (const [executionId, controller] of active) {
      if (!controller.signal.aborted) {
        controller.abort(new Error("TITAN emergency stop activated."));
        abortRequests += 1;
        appendAudit("execution.abort-requested", { executionId });
      }
    }
    appendAudit("emergency-stop.activated", { by: owner.subject, reason: stopReason });
    return { allowed: true, stopped: true, abortRequests };
  }

  async function resetEmergencyStop(context, acknowledged = false) {
    const owner = await requireOwner(context, "emergency-stop.reset");
    if (!owner) return { allowed: false, reason: "owner-authentication-required" };
    if (acknowledged !== true) {
      appendAudit("emergency-stop.reset-denied", { reason: "explicit-acknowledgement-required" });
      return { allowed: false, reason: "explicit-owner-acknowledgement-required" };
    }
    if (active.size > 0) {
      return { allowed: false, reason: "active-executions-must-finish-before-reset" };
    }

    stopped = false;
    appendAudit("emergency-stop.reset", { by: owner.subject, previousReason: stopReason });
    stopReason = null;
    stoppedAt = null;
    return { allowed: true, stopped: false };
  }

  function getStatus() {
    return Object.freeze({
      emergencyStopped: stopped,
      stopReason,
      stoppedAt,
      activeExecutions: active.size,
      permissionCount: grants.size
    });
  }

  function getAuditLog() {
    return audit.map((entry) => ({ ...entry }));
  }

  return Object.freeze({
    grantPermission,
    revokePermission,
    authorize,
    beginAction,
    emergencyStop,
    resetEmergencyStop,
    getStatus,
    getAuditLog
  });
}

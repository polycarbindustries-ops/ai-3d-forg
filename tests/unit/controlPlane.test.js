import test from "node:test";
import assert from "node:assert/strict";
import { createControlPlane, createMemoryGovernanceStore } from "../../server/security/controlPlane.js";

function setup() {
  let now = 1_800_000_000_000;
  const identities = new Map([
    ["owner-session", { authenticated: true, subject: "owner-1" }],
    ["user-session", { authenticated: true, subject: "user-2" }]
  ]);
  const control = createControlPlane({
    ownerSubject: "owner-1",
    authenticate: async (context) => identities.get(context?.session) || null,
    clock: () => now,
    maxGrantMs: 60_000
  });
  return { control, setNow: (value) => { now = value; } };
}

const scope = { action: "model.generate", resource: "3d-models", operation: "create" };

test("fails closed when authentication is absent or invalid", async () => {
  const { control } = setup();
  assert.equal((await control.grantPermission({}, scope, 1000)).allowed, false);
  assert.equal((await control.authorize({}, scope)).allowed, false);
});

test("only authenticated configured owner can issue a scoped permission", async () => {
  const { control } = setup();
  assert.equal((await control.grantPermission({ session: "user-session" }, scope, 1000)).allowed, false);
  const result = await control.grantPermission({ session: "owner-session" }, scope, 1000);
  assert.equal(result.allowed, true);
  assert.equal(result.grant.issuedBy, "owner-1");
});

test("permission requires an exact scope match", async () => {
  const { control } = setup();
  await control.grantPermission({ session: "owner-session" }, scope, 1000);
  assert.equal((await control.authorize({ session: "user-session" }, scope)).allowed, true);
  assert.equal((await control.authorize({ session: "user-session" }, { ...scope, operation: "delete" })).allowed, false);
});

test("expired and revoked permissions are denied", async () => {
  const { control, setNow } = setup();
  const grant = await control.grantPermission({ session: "owner-session" }, scope, 1000);
  setNow(1_800_000_002_000);
  assert.equal((await control.authorize({ session: "user-session" }, scope)).allowed, false);

  const second = await control.grantPermission({ session: "owner-session" }, scope, 1000);
  assert.equal((await control.revokePermission({ session: "owner-session" }, second.grant.id)).allowed, true);
  assert.equal((await control.authorize({ session: "user-session" }, scope)).allowed, false);
  assert.ok(grant.grant.id);
});

test("wildcards and excessive permission lifetimes are rejected", async () => {
  const { control } = setup();
  assert.equal((await control.grantPermission({ session: "owner-session" }, { ...scope, resource: "*" }, 1000)).allowed, false);
  assert.equal((await control.grantPermission({ session: "owner-session" }, scope, 60_001)).allowed, false);
});

test("emergency stop aborts active work and blocks new work", async () => {
  const { control } = setup();
  await control.grantPermission({ session: "owner-session" }, scope, 10_000);
  const execution = await control.beginAction({ session: "user-session" }, scope);
  assert.equal(execution.allowed, true);
  assert.equal(execution.signal.aborted, false);

  const stopped = await control.emergencyStop({ session: "owner-session" }, "manual test");
  assert.equal(stopped.allowed, true);
  assert.equal(execution.signal.aborted, true);
  assert.equal((await control.authorize({ session: "user-session" }, scope)).allowed, false);
  execution.finish();
  assert.equal((await control.getStatus()).emergencyStopped, true);
});

test("emergency stop cannot be reset by non-owner or without acknowledgement", async () => {
  const { control } = setup();
  await control.emergencyStop({ session: "owner-session" });
  assert.equal((await control.resetEmergencyStop({ session: "user-session" }, true)).allowed, false);
  assert.equal((await control.resetEmergencyStop({ session: "owner-session" }, false)).allowed, false);
  assert.equal((await control.getStatus()).emergencyStopped, true);
  assert.equal((await control.resetEmergencyStop({ session: "owner-session" }, true)).allowed, true);
});

test("audit log records grants, denials, revocations and stop events", async () => {
  const { control } = setup();
  const grant = await control.grantPermission({ session: "owner-session" }, scope, 1000);
  await control.authorize({ session: "user-session" }, scope);
  await control.revokePermission({ session: "owner-session" }, grant.grant.id);
  await control.emergencyStop({ session: "owner-session" });
  const types = (await control.getAuditLog()).map((entry) => entry.type);
  assert.ok(types.includes("permission.granted"));
  assert.ok(types.includes("authorization.allowed"));
  assert.ok(types.includes("permission.revoked"));
  assert.ok(types.includes("emergency-stop.activated"));
});

test("Emergency Stop still blocks local work if durable persistence fails", async () => {
  const base = createMemoryGovernanceStore();
  const store = { ...base, async setEmergencyStop() { throw new Error("database offline"); } };
  const control = createControlPlane({
    ownerSubject: "owner-1",
    authenticate: async () => ({ authenticated: true, subject: "owner-1" }),
    store
  });
  await assert.rejects(control.emergencyStop({}, "database outage"), /database offline/);
  assert.equal((await control.authorize({}, scope)).reason, "emergency-stop-active");
});

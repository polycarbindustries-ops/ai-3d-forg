import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRouteSecurity } from "../../server/security/routeSecurity.js";

const NOW = 1_800_000_000_000;
const SECRET = "route-security-unit-test-secret-32-bytes-minimum";
const ENV = {
  TITAN_OWNER_SUBJECT: "owner-123",
  TITAN_AUTH_HS256_SECRET: SECRET,
  TITAN_AUTH_ISSUER: "https://auth.example.test",
  TITAN_AUTH_AUDIENCE: "titan-brain-api",
  TITAN_AUTH_MAX_LIFETIME_SECONDS: "900"
};

function token(subject = "owner-123") {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = b64({ alg: "HS256", typ: "JWT" });
  const claims = b64({
    sub: subject,
    iss: ENV.TITAN_AUTH_ISSUER,
    aud: ENV.TITAN_AUTH_AUDIENCE,
    iat: Math.floor(NOW / 1000),
    exp: Math.floor(NOW / 1000) + 300
  });
  const input = `${header}.${claims}`;
  return `${input}.${createHmac("sha256", SECRET).update(input).digest("base64url")}`;
}

const ownerReq = () => ({ headers: { authorization: `Bearer ${token()}` } });
const guestReq = () => ({ headers: { authorization: `Bearer ${token("guest-9")}` } });

test("route security fails closed when server auth configuration is missing", async () => {
  const security = createRouteSecurity({ env: {} });
  assert.equal(security.isConfigured(), false);
  assert.equal((await security.beginAction({}, "agentPlan")).statusCode, 503);
});

test("only the configured owner can use protected routes", async () => {
  const security = createRouteSecurity({ env: ENV, clock: () => NOW });
  assert.equal((await security.requireOwner({ headers: {} })).statusCode, 401);
  assert.equal((await security.requireOwner(guestReq())).statusCode, 403);
  assert.equal((await security.requireOwner(ownerReq())).allowed, true);
});

test("owner must create an exact scoped permission before route execution", async () => {
  const security = createRouteSecurity({ env: ENV, clock: () => NOW });
  assert.equal((await security.beginAction(ownerReq(), "agentPlan")).statusCode, 403);
  assert.equal((await security.grantPermission(guestReq(), "agentPlan", 30_000)).statusCode, 403);
  const grant = await security.grantPermission(ownerReq(), "agentPlan", 30_000);
  assert.equal(grant.statusCode, 201);
  assert.equal(grant.grant.action, "agent.plan");
  const execution = await security.beginAction(ownerReq(), "agentPlan");
  assert.equal(execution.allowed, true);
  execution.finish();
});

test("unsupported scopes and wildcard routes cannot be granted", async () => {
  const security = createRouteSecurity({ env: ENV, clock: () => NOW });
  assert.equal((await security.grantPermission(ownerReq(), "*", 1000)).statusCode, 400);
  assert.equal((await security.grantPermission(ownerReq(), "unknown", 1000)).statusCode, 400);
});

test("Emergency Stop aborts registered actions and blocks new requests", async () => {
  const security = createRouteSecurity({ env: ENV, clock: () => NOW });
  await security.grantPermission(ownerReq(), "modelGenerate", 30_000);
  const execution = await security.beginAction(ownerReq(), "modelGenerate");
  assert.equal(execution.allowed, true);
  const stopped = await security.emergencyStop(ownerReq(), "test emergency stop");
  assert.equal(stopped.statusCode, 200);
  assert.equal(execution.signal.aborted, true);
  assert.equal((await security.beginAction(ownerReq(), "modelGenerate")).statusCode, 423);
  execution.finish();
  assert.equal((await security.resetEmergencyStop(ownerReq(), false)).statusCode, 409);
  assert.equal((await security.resetEmergencyStop(ownerReq(), true)).statusCode, 200);
});

test("owner-only status and audit access return no data to guests", async () => {
  const security = createRouteSecurity({ env: ENV, clock: () => NOW });
  assert.equal((await security.getOwnerStatus(guestReq())).statusCode, 403);
  assert.equal((await security.getOwnerAudit(guestReq())).statusCode, 403);
  assert.equal((await security.getOwnerStatus(ownerReq())).allowed, true);
  assert.equal((await security.getOwnerAudit(ownerReq())).allowed, true);
});

test("durable governance requirement fails closed without an injected persistent store", async () => {
  const security = createRouteSecurity({ env: { ...ENV, TITAN_REQUIRE_DURABLE_GOVERNANCE: "true" }, clock: () => NOW });
  assert.equal(security.isConfigured(), false);
  assert.equal((await security.beginAction(ownerReq(), "agentPlan")).statusCode, 503);
});

test("distributed execution requirement fails closed without a coordinator", async () => {
  const security = createRouteSecurity({ env: { ...ENV, TITAN_REQUIRE_DISTRIBUTED_EXECUTION: "true" }, clock: () => NOW });
  assert.equal(security.isConfigured(), false);
  assert.equal((await security.beginAction(ownerReq(), "agentPlan")).statusCode, 503);
});

test("provider budget controls require authenticated owner and an injected usage meter", async () => {
 const calls=[];
 const usageMeter={
  async setBudget(input){calls.push(input);return {provider_id:input.providerId,enabled:input.enabled};},
  async getUsage(id){return {provider_id:id,requests:2};},
  async getStaleReservations(id,age){return [{provider_id:id,olderThanMs:age}];}
 };
 const security=createRouteSecurity({env:ENV,clock:()=>NOW,usageMeter});
 assert.equal((await security.setProviderBudget(guestReq(),{providerId:"openai",enabled:true})).statusCode,403);
 const saved=await security.setProviderBudget(ownerReq(),{providerId:"openai",enabled:false,maxRequests:0,maxTokens:0,maxCostMicroUsd:0});
 assert.equal(saved.allowed,true);
 assert.equal(calls.length,1);
 assert.equal((await security.getProviderUsage(guestReq(),"openai")).statusCode,403);
 assert.equal((await security.getProviderUsage(ownerReq(),"openai")).usage.requests,2);
});

test("provider budget controls fail closed when no persistent usage meter exists", async () => {
 const security=createRouteSecurity({env:ENV,clock:()=>NOW});
 assert.equal((await security.setProviderBudget(ownerReq(),{providerId:"openai",enabled:true})).statusCode,503);
 assert.equal((await security.getProviderUsage(ownerReq(),"openai")).statusCode,503);
});

test("stale provider reservation review is owner-only",async()=>{
 const usageMeter={async setBudget(x){return x;},async getUsage(id){return {provider_id:id};},async getStaleReservations(id,age){return [{provider_id:id,age}];}};
 const security=createRouteSecurity({env:ENV,clock:()=>NOW,usageMeter});
 assert.equal((await security.getStaleProviderReservations(guestReq(),"openai",1800000)).statusCode,403);
 const result=await security.getStaleProviderReservations(ownerReq(),"openai",1800000);
 assert.equal(result.allowed,true);assert.equal(result.reservations[0].age,1800000);
});

test("provider health endpoints require authenticated owner and configured monitor",async()=>{
 const missing=createRouteSecurity({env:ENV,clock:()=>NOW});
 assert.equal((await missing.getProviderHealth(guestReq())).statusCode,403);
 assert.equal((await missing.getProviderHealth(ownerReq())).statusCode,503);
 assert.equal((await missing.checkProviderHealth(ownerReq())).statusCode,503);
});
test("owner can inspect and trigger bounded provider health checks",async()=>{
 const events=[];
 const monitor={getStatus:()=>[{providerId:"openai",status:"unknown"}],runChecks:async({providerIds}={})=>(providerIds||["openai"]).map(providerId=>({providerId,status:"healthy"}))};
 const security=createRouteSecurity({env:ENV,clock:()=>NOW,providerHealthMonitor:monitor});
 const status=await security.getProviderHealth(ownerReq());
 assert.equal(status.allowed,true);assert.equal(status.providers[0].status,"unknown");
 const checked=await security.checkProviderHealth(ownerReq(),["openai"]);
 assert.equal(checked.allowed,true);assert.equal(checked.providers[0].status,"healthy");
 const invalid=await security.checkProviderHealth(ownerReq(),Array(21).fill("openai"));
 assert.equal(invalid.statusCode,400);
 assert.equal((await security.checkProviderHealth(guestReq(),["openai"])).statusCode,403);
});

test("distributed rate limits reject excess requests and fail closed on store outages", async () => {
  const consumed = [];
  const limiter = {
    async consume(input) {
      consumed.push(input);
      if (input.key.startsWith("owner:")) return { allowed: false, retryAfterMs: 15000 };
      return { allowed: true, remaining: 119, retryAfterMs: 0 };
    }
  };
  const security = createRouteSecurity({ env: ENV, clock: () => NOW, rateLimiter: limiter });
  const denied = await security.beginAction(ownerReq(), "modelGenerate");
  assert.equal(denied.statusCode, 429);
  assert.equal(denied.reason, "owner-rate-limit-exceeded");
  assert.equal(denied.retryAfterMs, 15000);
  assert.equal(consumed.length, 2);
  assert.equal(consumed[0].maxRequests, 120);
  assert.equal(consumed[1].maxRequests, 8);

  const unavailable = createRouteSecurity({
    env: ENV,
    clock: () => NOW,
    rateLimiter: { consume: async () => { throw new Error("database unavailable"); } }
  });
  assert.equal((await unavailable.requireOwner(ownerReq())).statusCode, 503);
});

test("distributed rate limits can be required and missing configuration fails closed", async () => {
  const security = createRouteSecurity({
    env: { ...ENV, TITAN_REQUIRE_DISTRIBUTED_RATE_LIMITS: "true" },
    clock: () => NOW
  });
  assert.equal(security.isConfigured(), false);
  assert.equal((await security.beginAction(ownerReq(), "agentPlan")).statusCode, 503);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createControlPlane, createMemoryGovernanceStore } from "../../server/security/controlPlane.js";
const owner={authenticated:true,subject:"owner"};
const user={authenticated:true,subject:"user"};
const scope={action:"agent.plan",resource:"agent",operation:"execute"};
function plane(store){return createControlPlane({ownerSubject:"owner",authenticate:async()=>owner,store});}
test("governance state survives control-plane recreation when storage is shared",async()=>{
 const store=createMemoryGovernanceStore(),first=plane(store);
 const grant=await first.grantPermission({},scope,60000);
 await first.emergencyStop({},"persistent test stop");
 const second=plane(store);
 assert.equal((await second.getStatus()).emergencyStopped,true);
 assert.equal((await second.authorize({},scope)).reason,"emergency-stop-active");
 await second.resetEmergencyStop({},true);
 assert.equal((await second.authorize({},scope)).allowed,true);
 assert.equal((await second.getAuditLog()).some(x=>x.type==="permission.granted"),true);
 assert.equal(grant.allowed,true);
});

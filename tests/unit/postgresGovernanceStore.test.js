import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresGovernanceStore } from "../../server/security/postgresGovernanceStore.js";

function fakePool(state) {
 return { async query(sql,p=[]) {
  if(sql.startsWith("INSERT INTO titan_permission_grants")) {
   state.grants.set(p[0],{id:p[0],action:p[1],resource:p[2],operation:p[3],issuedBy:p[4],issuedAt:p[5],expiresAt:p[6],revokedAt:null});return {rowCount:1,rows:[]};
  }
  if(sql.startsWith("UPDATE titan_permission_grants")) {
   const g=state.grants.get(p[0]);if(!g||g.revokedAt!==null)return {rowCount:0,rows:[]};g.revokedAt=p[1];return {rowCount:1,rows:[]};
  }
  if(sql.startsWith("SELECT id,action,resource")) {
   const g=[...state.grants.values()].find(x=>x.action===p[0]&&x.resource===p[1]&&x.operation===p[2]&&x.issuedBy===p[3]&&x.revokedAt===null&&x.expiresAt>p[4]);return {rows:g?[g]:[]};
  }
  if(sql.startsWith("SELECT COUNT(*)"))return {rows:[{count:state.grants.size}]};
  if(sql.startsWith("INSERT INTO titan_security_audit")){state.audit.push({id:p[0],at:p[1],type:p[2],...JSON.parse(p[3])});return {rowCount:1,rows:[]};}
  if(sql.startsWith("SELECT id,at,event_type"))return {rows:state.audit.slice().sort((a,b)=>b.at-a.at).slice(0,p[0]).map(x=>({id:x.id,at:x.at,type:x.type,details:Object.fromEntries(Object.entries(x).filter(([k])=>!["id","at","type"].includes(k)))}))};
  if(sql.startsWith("SELECT stopped,reason"))return {rows:state.stop?[{stopped:state.stop.stopped,reason:state.stop.reason,stoppedAt:state.stop.stoppedAt}]:[]};
  if(sql.startsWith("INSERT INTO titan_emergency_state")){state.stop={stopped:p[0],reason:p[1],stoppedAt:p[2]};return {rowCount:1,rows:[]};}
  throw new Error("Unexpected SQL: "+sql);
 }};
}
test("permissions, audit and emergency latch persist across store instances",async()=>{
 const state={grants:new Map(),audit:[],stop:null},pool=fakePool(state);
 const first=createPostgresGovernanceStore({pool}),second=createPostgresGovernanceStore({pool});
 const grant={id:"11111111-1111-4111-8111-111111111111",action:"model.generate",resource:"3d-models",operation:"create",issuedBy:"owner",issuedAt:1000,expiresAt:5000};
 await first.createGrant(grant);
 assert.equal((await second.findActiveGrant(grant,2000,"owner")).id,grant.id);
 await first.appendAudit({id:"22222222-2222-4222-8222-222222222222",at:2000,type:"permission.granted",grantId:grant.id});
 assert.equal((await second.listAudit())[0].grantId,grant.id);
 await first.setEmergencyStop({stopped:true,reason:"test",stoppedAt:3000});
 assert.equal((await second.getEmergencyStop()).stopped,true);
 await second.revokeGrant(grant.id,3500);
 assert.equal(await first.findActiveGrant(grant,4000,"owner"),null);
});
test("database failures propagate to caller",async()=>{
 const store=createPostgresGovernanceStore({pool:{query:async()=>{throw new Error("database offline");}}});
 await assert.rejects(store.getEmergencyStop(),/database offline/);
 await assert.rejects(store.appendAudit({id:"x",at:1,type:"test"}),/database offline/);
});
test("requires a valid query pool and audit limit",()=>{
 assert.throws(()=>createPostgresGovernanceStore({pool:{}}),/query pool/);
 assert.throws(()=>createPostgresGovernanceStore({pool:{query(){}},auditLimit:0}),/auditLimit/);
});

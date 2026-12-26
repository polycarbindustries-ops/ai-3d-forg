import test from "node:test";
import assert from "node:assert/strict";
// Task 130: collaboration-presence-privacy. Draft-only deterministic policy foundation.
export function presencePayload(user){if(!user||typeof user.id!=='string')throw new TypeError('user id required');return {userId:user.id.slice(0,80),displayName:typeof user.displayName==='string'?user.displayName.slice(0,60):'Collaborator',email:null,location:null}}
test("Task 130 contract",()=>{const p=presencePayload({id:'u',displayName:'A',email:'private@example.com',location:'home'});assert.equal(p.email,null);assert.equal(p.location,null);assert.equal(p.displayName,'A');});

import test from "node:test";
import assert from "node:assert/strict";
// Task 131: export-job-policy. Draft-only deterministic policy foundation.
export function canStartExport({format,consent=false,quotaAvailable=false}={}){if(!consent)return {ok:false,reason:'consent_required'};if(!quotaAvailable)return {ok:false,reason:'quota_exceeded'};if(!['glb','gltf','png','jpg'].includes(format))return {ok:false,reason:'format_blocked'};return {ok:true}}
test("Task 131 contract",()=>{assert.equal(canStartExport({format:'glb',consent:true,quotaAvailable:true}).ok,true);assert.equal(canStartExport({format:'glb'}).reason,'consent_required');assert.equal(canStartExport({format:'exe',consent:true,quotaAvailable:true}).ok,false);});

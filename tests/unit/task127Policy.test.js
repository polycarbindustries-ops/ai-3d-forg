import test from "node:test";
import assert from "node:assert/strict";
// Task 127: asset-provenance-license-metadata. Draft-only deterministic policy foundation.
export function validateAssetProvenance(p){if(!p||typeof p.source!=='string'||!p.source.trim()||typeof p.license!=='string'||!p.license.trim())return {ok:false,reason:'provenance_required'};return {ok:true,source:p.source.trim(),license:p.license.trim(),reviewRequired:true}}
test("Task 127 contract",()=>{assert.equal(validateAssetProvenance({source:'User upload',license:'CC0'}).ok,true);assert.equal(validateAssetProvenance({source:'x'}).ok,false);});

import test from "node:test";
import assert from "node:assert/strict";
// Task 126: asset-import-validation. Draft-only deterministic policy foundation.
export function validateAssetImport({format,size}={},limits={maxBytes:50000000}){const allowed=['glb','gltf','obj','stl'];if(!allowed.includes(String(format).toLowerCase()))return {ok:false,reason:'format_blocked'};if(!Number.isSafeInteger(size)||size<0||size>limits.maxBytes)return {ok:false,reason:'size_blocked'};return {ok:true,format:String(format).toLowerCase()}}
test("Task 126 contract",()=>{assert.equal(validateAssetImport({format:'glb',size:100}).ok,true);assert.equal(validateAssetImport({format:'exe',size:10}).ok,false);assert.equal(validateAssetImport({format:'obj',size:100},{maxBytes:50}).reason,'size_blocked');});

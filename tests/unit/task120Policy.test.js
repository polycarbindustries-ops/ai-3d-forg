import test from "node:test";
import assert from "node:assert/strict";
// Task 120: file-upload-intake-validation. Draft-only deterministic policy foundation.
export function validateUpload(meta,{maxBytes=10000000}={}){if(!meta||!Number.isSafeInteger(meta.size)||meta.size<0)return {ok:false,reason:'invalid_size'};if(meta.size>maxBytes)return {ok:false,reason:'too_large'};if(typeof meta.name!=='string'||!meta.name.trim())return {ok:false,reason:'invalid_name'};return {ok:true,name:meta.name.replace(/[\\/]/g,'_').slice(0,180),size:meta.size}}
test("Task 120 contract",()=>{assert.equal(validateUpload({name:'a.png',size:10}).ok,true);assert.equal(validateUpload({name:'x',size:11},{maxBytes:10}).reason,'too_large');assert.equal(validateUpload({name:'x',size:-1}).ok,false);});

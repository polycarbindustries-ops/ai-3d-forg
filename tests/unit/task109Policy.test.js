import test from "node:test";
import assert from "node:assert/strict";
// Task 109: privacy-safe-response-cache. Deterministic, draft-only policy test.
export function cachePolicy({dataClass='public',consent=false,ttlSeconds=0}={}){const allowed=dataClass==='public'||(dataClass==='internal'&&consent===true);return {cache:allowed&&Number.isInteger(ttlSeconds)&&ttlSeconds>0&&ttlSeconds<=3600,ttlSeconds:allowed?Math.min(Math.max(ttlSeconds,0),3600):0}}
test("Task 109 policy contract",()=>{assert.equal(cachePolicy({dataClass:'confidential',consent:true,ttlSeconds:60}).cache,false);assert.equal(cachePolicy({dataClass:'public',ttlSeconds:60}).cache,true);});

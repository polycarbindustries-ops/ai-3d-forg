import test from "node:test";
import assert from "node:assert/strict";
// Task 107: provider-rate-limiter. Deterministic, draft-only policy test.
export function allowRequest({now=0,windowStart=0,count=0,limit=10,windowMs=60000}={}){if(now-windowStart>=windowMs)return {allowed:true,nextCount:1};return {allowed:count<limit,nextCount:count<limit?count+1:count}}
test("Task 107 policy contract",()=>{assert.equal(allowRequest({now:10,windowStart:0,count:9,limit:10}).allowed,true);assert.equal(allowRequest({now:10,windowStart:0,count:10,limit:10}).allowed,false);});

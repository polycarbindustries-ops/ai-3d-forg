import test from "node:test";
import assert from "node:assert/strict";
// Task 106: secret-leak-prevention. Deterministic, draft-only policy test.
export function detectSecretRisk(text=''){const hits=[];if(/-----BEGIN (RSA |EC )?PRIVATE KEY-----/.test(text))hits.push('private-key');if(/(api[_-]?key|access[_-]?token|password)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{12,}/i.test(text))hits.push('credential-like-string');return {blocked:hits.length>0,hits}}
test("Task 106 policy contract",()=>{assert.equal(detectSecretRisk('api_key=abcdefghijklmnop').blocked,true);assert.equal(detectSecretRisk('hello world').blocked,false);});

import test from "node:test";
import assert from "node:assert/strict";
import { validateSharedCreativeStudio, TASK_174_POLICY } from "../../www/js/creative/sharedCreativeStudio.js";
const fixture = Object.fromEntries(TASK_174_POLICY.requiredFields.map(k => [k, k+"-example"]));
test("Task 174 accepts complete input",()=>{const r=validateSharedCreativeStudio(fixture);assert.equal(r.ok,true);assert.equal(r.normalized.task,174);assert.equal(r.normalized.externalCallsEnabled,false);assert.equal(r.normalized.paidSpendAllowed,false)});
test("Task 174 rejects missing fields",()=>{const r=validateSharedCreativeStudio({});assert.equal(r.ok,false);assert.equal(r.errors.length,TASK_174_POLICY.requiredFields.length)});
test("Task 174 rejects non-object input",()=>assert.equal(validateSharedCreativeStudio(null).ok,false));

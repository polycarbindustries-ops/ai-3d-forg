import test from "node:test";
import assert from "node:assert/strict";
import { validateImageUnderstandingPipeline, TASK_177_POLICY } from "../../www/js/creative/imageUnderstandingPipeline.js";
const fixture = Object.fromEntries(TASK_177_POLICY.requiredFields.map(k => [k, k+"-example"]));
test("Task 177 accepts complete input",()=>{const r=validateImageUnderstandingPipeline(fixture);assert.equal(r.ok,true);assert.equal(r.normalized.task,177);assert.equal(r.normalized.externalCallsEnabled,false);assert.equal(r.normalized.paidSpendAllowed,false)});
test("Task 177 rejects missing fields",()=>{const r=validateImageUnderstandingPipeline({});assert.equal(r.ok,false);assert.equal(r.errors.length,TASK_177_POLICY.requiredFields.length)});
test("Task 177 rejects non-object input",()=>assert.equal(validateImageUnderstandingPipeline(null).ok,false));

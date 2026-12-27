import test from "node:test";
import assert from "node:assert/strict";
import { validateCreativeProjectSchema, TASK_175_POLICY } from "../../www/js/creative/creativeProjectSchema.js";
const fixture = Object.fromEntries(TASK_175_POLICY.requiredFields.map(k => [k, k+"-example"]));
test("Task 175 accepts complete input",()=>{const r=validateCreativeProjectSchema(fixture);assert.equal(r.ok,true);assert.equal(r.normalized.task,175);assert.equal(r.normalized.externalCallsEnabled,false);assert.equal(r.normalized.paidSpendAllowed,false)});
test("Task 175 rejects missing fields",()=>{const r=validateCreativeProjectSchema({});assert.equal(r.ok,false);assert.equal(r.errors.length,TASK_175_POLICY.requiredFields.length)});
test("Task 175 rejects non-object input",()=>assert.equal(validateCreativeProjectSchema(null).ok,false));

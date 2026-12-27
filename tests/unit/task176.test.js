import test from "node:test";
import assert from "node:assert/strict";
import { validateCreativeAssetProvenance, TASK_176_POLICY } from "../../www/js/creative/creativeAssetProvenance.js";
const fixture = Object.fromEntries(TASK_176_POLICY.requiredFields.map(k => [k, k+"-example"]));
test("Task 176 accepts complete input",()=>{const r=validateCreativeAssetProvenance(fixture);assert.equal(r.ok,true);assert.equal(r.normalized.task,176);assert.equal(r.normalized.externalCallsEnabled,false);assert.equal(r.normalized.paidSpendAllowed,false)});
test("Task 176 rejects missing fields",()=>{const r=validateCreativeAssetProvenance({});assert.equal(r.ok,false);assert.equal(r.errors.length,TASK_176_POLICY.requiredFields.length)});
test("Task 176 rejects non-object input",()=>assert.equal(validateCreativeAssetProvenance(null).ok,false));

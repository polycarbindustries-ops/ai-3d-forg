import test from "node:test";
import assert from "node:assert/strict";
import {validateTask197Input,TASK_197_REQUIRED_FIELDS} from "../../server/human/task197Policy.js";
test("Task 197 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_197_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask197Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,197);assert.equal(r.policy.paidSpend,false);});
test("Task 197 rejects missing or invalid input",()=>{assert.equal(validateTask197Input({}).ok,false);assert.equal(validateTask197Input(null).ok,false);assert.equal(validateTask197Input([]).ok,false);});
test("Task 197 blocks external actions",()=>{const input=Object.fromEntries(TASK_197_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask197Input(input).ok,false);});

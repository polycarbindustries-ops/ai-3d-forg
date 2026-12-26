import test from "node:test";
import assert from "node:assert/strict";
import {validateTask210Input,TASK_210_REQUIRED_FIELDS} from "../../server/human/task210Policy.js";
test("Task 210 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_210_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask210Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,210);assert.equal(r.policy.paidSpend,false);});
test("Task 210 rejects missing or invalid input",()=>{assert.equal(validateTask210Input({}).ok,false);assert.equal(validateTask210Input(null).ok,false);assert.equal(validateTask210Input([]).ok,false);});
test("Task 210 blocks external actions",()=>{const input=Object.fromEntries(TASK_210_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask210Input(input).ok,false);});

import test from "node:test";
import assert from "node:assert/strict";
import {validateTask196Input,TASK_196_REQUIRED_FIELDS} from "../../server/human/task196Policy.js";
test("Task 196 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_196_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask196Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,196);assert.equal(r.policy.paidSpend,false);});
test("Task 196 rejects missing or invalid input",()=>{assert.equal(validateTask196Input({}).ok,false);assert.equal(validateTask196Input(null).ok,false);assert.equal(validateTask196Input([]).ok,false);});
test("Task 196 blocks external actions",()=>{const input=Object.fromEntries(TASK_196_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask196Input(input).ok,false);});

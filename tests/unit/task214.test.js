import test from "node:test";
import assert from "node:assert/strict";
import {validateTask214Input,TASK_214_REQUIRED_FIELDS} from "../../server/human/task214Policy.js";
test("Task 214 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_214_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask214Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,214);assert.equal(r.policy.paidSpend,false);});
test("Task 214 rejects missing or invalid input",()=>{assert.equal(validateTask214Input({}).ok,false);assert.equal(validateTask214Input(null).ok,false);assert.equal(validateTask214Input([]).ok,false);});
test("Task 214 blocks external actions",()=>{const input=Object.fromEntries(TASK_214_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask214Input(input).ok,false);});

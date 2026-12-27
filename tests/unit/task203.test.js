import test from "node:test";
import assert from "node:assert/strict";
import {validateTask203Input,TASK_203_REQUIRED_FIELDS} from "../../server/human/task203Policy.js";
test("Task 203 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_203_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask203Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,203);assert.equal(r.policy.paidSpend,false);});
test("Task 203 rejects missing or invalid input",()=>{assert.equal(validateTask203Input({}).ok,false);assert.equal(validateTask203Input(null).ok,false);assert.equal(validateTask203Input([]).ok,false);});
test("Task 203 blocks external actions",()=>{const input=Object.fromEntries(TASK_203_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask203Input(input).ok,false);});

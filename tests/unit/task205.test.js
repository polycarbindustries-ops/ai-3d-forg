import test from "node:test";
import assert from "node:assert/strict";
import {validateTask205Input,TASK_205_REQUIRED_FIELDS} from "../../server/human/task205Policy.js";
test("Task 205 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_205_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask205Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,205);assert.equal(r.policy.paidSpend,false);});
test("Task 205 rejects missing or invalid input",()=>{assert.equal(validateTask205Input({}).ok,false);assert.equal(validateTask205Input(null).ok,false);assert.equal(validateTask205Input([]).ok,false);});
test("Task 205 blocks external actions",()=>{const input=Object.fromEntries(TASK_205_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask205Input(input).ok,false);});

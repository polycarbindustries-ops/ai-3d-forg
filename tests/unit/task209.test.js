import test from "node:test";
import assert from "node:assert/strict";
import {validateTask209Input,TASK_209_REQUIRED_FIELDS} from "../../server/human/task209Policy.js";
test("Task 209 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_209_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask209Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,209);assert.equal(r.policy.paidSpend,false);});
test("Task 209 rejects missing or invalid input",()=>{assert.equal(validateTask209Input({}).ok,false);assert.equal(validateTask209Input(null).ok,false);assert.equal(validateTask209Input([]).ok,false);});
test("Task 209 blocks external actions",()=>{const input=Object.fromEntries(TASK_209_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask209Input(input).ok,false);});

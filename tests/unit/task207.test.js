import test from "node:test";
import assert from "node:assert/strict";
import {validateTask207Input,TASK_207_REQUIRED_FIELDS} from "../../server/human/task207Policy.js";
test("Task 207 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_207_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask207Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,207);assert.equal(r.policy.paidSpend,false);});
test("Task 207 rejects missing or invalid input",()=>{assert.equal(validateTask207Input({}).ok,false);assert.equal(validateTask207Input(null).ok,false);assert.equal(validateTask207Input([]).ok,false);});
test("Task 207 blocks external actions",()=>{const input=Object.fromEntries(TASK_207_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask207Input(input).ok,false);});

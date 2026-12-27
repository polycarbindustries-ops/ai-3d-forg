import test from "node:test";
import assert from "node:assert/strict";
import {validateTask198Input,TASK_198_REQUIRED_FIELDS} from "../../server/human/task198Policy.js";
test("Task 198 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_198_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask198Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,198);assert.equal(r.policy.paidSpend,false);});
test("Task 198 rejects missing or invalid input",()=>{assert.equal(validateTask198Input({}).ok,false);assert.equal(validateTask198Input(null).ok,false);assert.equal(validateTask198Input([]).ok,false);});
test("Task 198 blocks external actions",()=>{const input=Object.fromEntries(TASK_198_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask198Input(input).ok,false);});

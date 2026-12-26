import test from "node:test";
import assert from "node:assert/strict";
import {validateTask195Input,TASK_195_REQUIRED_FIELDS} from "../../server/human/task195Policy.js";
test("Task 195 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_195_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask195Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,195);assert.equal(r.policy.paidSpend,false);});
test("Task 195 rejects missing or invalid input",()=>{assert.equal(validateTask195Input({}).ok,false);assert.equal(validateTask195Input(null).ok,false);assert.equal(validateTask195Input([]).ok,false);});
test("Task 195 blocks external actions",()=>{const input=Object.fromEntries(TASK_195_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask195Input(input).ok,false);});

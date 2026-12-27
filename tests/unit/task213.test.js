import test from "node:test";
import assert from "node:assert/strict";
import {validateTask213Input,TASK_213_REQUIRED_FIELDS} from "../../server/human/task213Policy.js";
test("Task 213 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_213_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask213Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,213);assert.equal(r.policy.paidSpend,false);});
test("Task 213 rejects missing or invalid input",()=>{assert.equal(validateTask213Input({}).ok,false);assert.equal(validateTask213Input(null).ok,false);assert.equal(validateTask213Input([]).ok,false);});
test("Task 213 blocks external actions",()=>{const input=Object.fromEntries(TASK_213_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask213Input(input).ok,false);});

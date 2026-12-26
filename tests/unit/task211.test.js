import test from "node:test";
import assert from "node:assert/strict";
import {validateTask211Input,TASK_211_REQUIRED_FIELDS} from "../../server/human/task211Policy.js";
test("Task 211 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_211_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask211Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,211);assert.equal(r.policy.paidSpend,false);});
test("Task 211 rejects missing or invalid input",()=>{assert.equal(validateTask211Input({}).ok,false);assert.equal(validateTask211Input(null).ok,false);assert.equal(validateTask211Input([]).ok,false);});
test("Task 211 blocks external actions",()=>{const input=Object.fromEntries(TASK_211_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask211Input(input).ok,false);});

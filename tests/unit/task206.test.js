import test from "node:test";
import assert from "node:assert/strict";
import {validateTask206Input,TASK_206_REQUIRED_FIELDS} from "../../server/human/task206Policy.js";
test("Task 206 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_206_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask206Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,206);assert.equal(r.policy.paidSpend,false);});
test("Task 206 rejects missing or invalid input",()=>{assert.equal(validateTask206Input({}).ok,false);assert.equal(validateTask206Input(null).ok,false);assert.equal(validateTask206Input([]).ok,false);});
test("Task 206 blocks external actions",()=>{const input=Object.fromEntries(TASK_206_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask206Input(input).ok,false);});

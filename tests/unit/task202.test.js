import test from "node:test";
import assert from "node:assert/strict";
import {validateTask202Input,TASK_202_REQUIRED_FIELDS} from "../../server/human/task202Policy.js";
test("Task 202 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_202_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask202Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,202);assert.equal(r.policy.paidSpend,false);});
test("Task 202 rejects missing or invalid input",()=>{assert.equal(validateTask202Input({}).ok,false);assert.equal(validateTask202Input(null).ok,false);assert.equal(validateTask202Input([]).ok,false);});
test("Task 202 blocks external actions",()=>{const input=Object.fromEntries(TASK_202_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask202Input(input).ok,false);});

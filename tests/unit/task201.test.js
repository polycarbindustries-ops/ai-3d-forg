import test from "node:test";
import assert from "node:assert/strict";
import {validateTask201Input,TASK_201_REQUIRED_FIELDS} from "../../server/human/task201Policy.js";
test("Task 201 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_201_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask201Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,201);assert.equal(r.policy.paidSpend,false);});
test("Task 201 rejects missing or invalid input",()=>{assert.equal(validateTask201Input({}).ok,false);assert.equal(validateTask201Input(null).ok,false);assert.equal(validateTask201Input([]).ok,false);});
test("Task 201 blocks external actions",()=>{const input=Object.fromEntries(TASK_201_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask201Input(input).ok,false);});

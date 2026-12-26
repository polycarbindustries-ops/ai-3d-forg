import test from "node:test";
import assert from "node:assert/strict";
import {validateTask208Input,TASK_208_REQUIRED_FIELDS} from "../../server/human/task208Policy.js";
test("Task 208 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_208_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask208Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,208);assert.equal(r.policy.paidSpend,false);});
test("Task 208 rejects missing or invalid input",()=>{assert.equal(validateTask208Input({}).ok,false);assert.equal(validateTask208Input(null).ok,false);assert.equal(validateTask208Input([]).ok,false);});
test("Task 208 blocks external actions",()=>{const input=Object.fromEntries(TASK_208_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask208Input(input).ok,false);});

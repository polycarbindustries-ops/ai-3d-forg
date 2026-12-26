import test from "node:test";
import assert from "node:assert/strict";
import {validateTask204Input,TASK_204_REQUIRED_FIELDS} from "../../server/human/task204Policy.js";
test("Task 204 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_204_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask204Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,204);assert.equal(r.policy.paidSpend,false);});
test("Task 204 rejects missing or invalid input",()=>{assert.equal(validateTask204Input({}).ok,false);assert.equal(validateTask204Input(null).ok,false);assert.equal(validateTask204Input([]).ok,false);});
test("Task 204 blocks external actions",()=>{const input=Object.fromEntries(TASK_204_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask204Input(input).ok,false);});

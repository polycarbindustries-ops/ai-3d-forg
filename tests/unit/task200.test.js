import test from "node:test";
import assert from "node:assert/strict";
import {validateTask200Input,TASK_200_REQUIRED_FIELDS} from "../../server/human/task200Policy.js";
test("Task 200 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_200_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask200Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,200);assert.equal(r.policy.paidSpend,false);});
test("Task 200 rejects missing or invalid input",()=>{assert.equal(validateTask200Input({}).ok,false);assert.equal(validateTask200Input(null).ok,false);assert.equal(validateTask200Input([]).ok,false);});
test("Task 200 blocks external actions",()=>{const input=Object.fromEntries(TASK_200_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask200Input(input).ok,false);});

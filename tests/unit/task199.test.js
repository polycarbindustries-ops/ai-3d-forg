import test from "node:test";
import assert from "node:assert/strict";
import {validateTask199Input,TASK_199_REQUIRED_FIELDS} from "../../server/human/task199Policy.js";
test("Task 199 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_199_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask199Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,199);assert.equal(r.policy.paidSpend,false);});
test("Task 199 rejects missing or invalid input",()=>{assert.equal(validateTask199Input({}).ok,false);assert.equal(validateTask199Input(null).ok,false);assert.equal(validateTask199Input([]).ok,false);});
test("Task 199 blocks external actions",()=>{const input=Object.fromEntries(TASK_199_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask199Input(input).ok,false);});

import test from "node:test";
import assert from "node:assert/strict";
import {validateTask212Input,TASK_212_REQUIRED_FIELDS} from "../../server/human/task212Policy.js";
test("Task 212 accepts complete bounded input",()=>{const input=Object.fromEntries(TASK_212_REQUIRED_FIELDS.map(k=>[k,"evidence"]));const r=validateTask212Input(input);assert.equal(r.ok,true);assert.equal(r.taskId,212);assert.equal(r.policy.paidSpend,false);});
test("Task 212 rejects missing or invalid input",()=>{assert.equal(validateTask212Input({}).ok,false);assert.equal(validateTask212Input(null).ok,false);assert.equal(validateTask212Input([]).ok,false);});
test("Task 212 blocks external actions",()=>{const input=Object.fromEntries(TASK_212_REQUIRED_FIELDS.map(k=>[k,"evidence"]));input.externalCalls=true;assert.equal(validateTask212Input(input).ok,false);});

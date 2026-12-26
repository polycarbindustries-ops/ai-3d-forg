import test from "node:test";
import assert from "node:assert/strict";
import { validateProgressEvent } from "../../server/agent/task79Policy.js";

test("Learner progress ledger policy accepts valid input and rejects unsafe/incomplete input",()=>{ assert.equal(validateProgressEvent({type:'lesson-completed',learnerRef:'anon-1',at:1}).ok,true); assert.equal(validateProgressEvent({type:'unknown',learnerRef:'x',at:1}).ok,false); });

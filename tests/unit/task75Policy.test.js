import test from "node:test";
import assert from "node:assert/strict";
import { validateCurriculum } from "../../server/agent/task75Policy.js";

test("Curriculum graph policy accepts valid input and rejects unsafe/incomplete input",()=>{ assert.equal(validateCurriculum({nodes:[{id:'a'},{id:'b'}],edges:[{from:'a',to:'b'}]}).ok,true); assert.equal(validateCurriculum({nodes:[{id:'a'},{id:'b'}],edges:[{from:'a',to:'b'},{from:'b',to:'a'}]}).ok,false); });

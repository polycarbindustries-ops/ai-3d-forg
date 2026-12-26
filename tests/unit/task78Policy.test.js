import test from "node:test";
import assert from "node:assert/strict";
import { scoreRubric } from "../../server/agent/task78Policy.js";

test("Assessment rubric engine policy accepts valid input and rejects unsafe/incomplete input",()=>{ assert.equal(scoreRubric({criteria:[{id:'x',max:5}],scores:{x:4}}).ratio,0.8); assert.equal(scoreRubric({criteria:[{id:'x',max:5}],scores:{x:6}}).ok,false); });

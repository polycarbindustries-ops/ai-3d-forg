import test from "node:test";
import assert from "node:assert/strict";
import { chooseNextLesson } from "../../server/agent/task77Policy.js";

test("Adaptive learning sequencer policy accepts valid input and rejects unsafe/incomplete input",()=>{ assert.equal(chooseNextLesson({lessons:[{id:'b',prerequisites:['a']},{id:'a'}]}).lessonId,'a'); assert.equal(chooseNextLesson({lessons:[{id:'b',prerequisites:['a']}]}).ok,false); });

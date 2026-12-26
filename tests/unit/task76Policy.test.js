import test from "node:test";
import assert from "node:assert/strict";
import { validateLessonSource } from "../../server/agent/task76Policy.js";

test("Lesson provenance and licensing policy accepts valid input and rejects unsafe/incomplete input",()=>{ assert.equal(validateLessonSource({url:'https://example.org/a',license:'CC BY 4.0',evidence:'license page'}).requiresReview,true); assert.equal(validateLessonSource({url:'http://example.org',license:'x',evidence:'y'}).ok,false); });

import test from "node:test";import assert from "node:assert/strict";
import { validateCitation } from "../../server/agent/task83Policy.js";
// Task 83: knowledge-citation-registry; deterministic draft-only policy foundation.
assert.equal(validateCitation({title:'T',url:'https://example.org',publisher:'P',accessedAt:1}).requiresHumanVerification,true);assert.equal(validateCitation({url:'http://example.org'}).ok,false);
test("Task 83 policy rejects malformed and boundary inputs",()=>{ assert.equal(validateCitation(null).ok,false); });

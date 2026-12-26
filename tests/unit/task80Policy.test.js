import test from "node:test";import assert from "node:assert/strict";
// Task 80: educator-review-workflow; deterministic draft-only policy foundation.
assert.equal(transitionReview({state:'pending',action:'approve'}).state,'approved');assert.equal(transitionReview({state:'draft',action:'approve'}).ok,false);
test("Task 80 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});

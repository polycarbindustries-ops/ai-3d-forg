import test from "node:test";import assert from "node:assert/strict";
import { transitionReview } from "../../server/agent/task80Policy.js";
// Task 80: educator-review-workflow; deterministic draft-only policy foundation.
assert.equal(transitionReview({state:'pending',action:'approve'}).state,'approved');assert.equal(transitionReview({state:'draft',action:'approve'}).ok,false);
test("Task 80 policy rejects malformed and boundary inputs",()=>{ assert.equal(transitionReview(null).ok,false); });

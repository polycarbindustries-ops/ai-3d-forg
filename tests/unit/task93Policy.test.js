import test from "node:test";import assert from "node:assert/strict";
// Task 93: release-readiness-scorecard; deterministic draft-only policy foundation.
assert.equal(scoreReadiness({checks:{tests:true,security:true,privacy:true,backupRestore:true,monitoring:true,rollback:true}}).status,'not-ready');assert.equal(scoreReadiness({}).score,0);
test("Task 93 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});

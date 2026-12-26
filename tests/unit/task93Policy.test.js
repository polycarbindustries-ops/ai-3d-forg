import test from "node:test";import assert from "node:assert/strict";
import { scoreReadiness } from "../../server/agent/task93Policy.js";
// Task 93: release-readiness-scorecard; deterministic draft-only policy foundation.
assert.equal(scoreReadiness({checks:{tests:true,security:true,privacy:true,backupRestore:true,monitoring:true,rollback:true}}).status,'not-ready');assert.equal(scoreReadiness({}).score,0);
test("Task 93 requires explicit owner and deployment approval",()=>{ assert.equal(scoreReadiness({checks:{tests:true,security:true,privacy:true,backupRestore:true,monitoring:true,rollback:true}}).status,'not-ready'); });

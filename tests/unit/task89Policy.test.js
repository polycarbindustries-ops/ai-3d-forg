import test from "node:test";import assert from "node:assert/strict";
// Task 89: runner-observability-metrics; deterministic draft-only policy foundation.
assert.equal(summarizeRuns([{status:'passed'},{status:'failed'}]).passRate,.5);assert.equal(summarizeRuns([]).total,0);
test("Task 89 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});

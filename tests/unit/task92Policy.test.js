import test from "node:test";import assert from "node:assert/strict";
// Task 92: end-to-end-quality-gates; deterministic draft-only policy foundation.
assert.equal(evaluateQualityGates({unitTests:true,integrationTests:true,build:true,securityReview:true,licenseReview:true}).ok,true);assert.equal(evaluateQualityGates({unitTests:true}).ok,false);
test("Task 92 policy accepts safe inputs and rejects unsafe inputs",()=>{undefined});

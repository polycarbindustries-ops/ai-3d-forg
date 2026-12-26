import test from "node:test";import assert from "node:assert/strict";
import { authorizeLearningData } from "../../server/agent/task82Policy.js";
// Task 82: privacy-consent-policy; deterministic draft-only policy foundation.
assert.equal(authorizeLearningData({consent:true,purpose:'education-progress',dataMinimized:true,retentionDays:30}).ok,true);assert.equal(authorizeLearningData({purpose:'ads'}).ok,false);
test("Task 82 policy rejects malformed and boundary inputs",()=>{ assert.equal(authorizeLearningData(null).ok,false); });

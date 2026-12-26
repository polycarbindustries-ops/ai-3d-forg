const test = require("node:test");
const assert = require("node:assert/strict");
const { validateLocalizedSafety } = require("../../www/js/i18n/multilingualSafety.js");
test("Task 166 multilingual-safety-policy policy",()=>{assert.equal(validateLocalizedSafety({sourceReviewed:true,targetReviewed:true,meaningPreserved:true}).ready,true);assert.equal(validateLocalizedSafety({highRisk:true}).requiresHumanReview,true);});

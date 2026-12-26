import test from "node:test";
import assert from "node:assert/strict";
import { validateLocalizedSafety } from "../../www/js/i18n/multilingualSafety.js";
test("Task 166 multilingual-safety-policy policy",()=>{assert.equal(validateLocalizedSafety({sourceReviewed:true,targetReviewed:true,meaningPreserved:true}).ready,true);assert.equal(validateLocalizedSafety({highRisk:true}).requiresHumanReview,true);});

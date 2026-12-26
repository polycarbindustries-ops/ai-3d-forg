import test from "node:test";
import assert from "node:assert/strict";
import { validateTranslationCorrection } from "../../www/js/i18n/translationCorrection.js";
test("Task 170 user-translation-correction policy",()=>{assert.equal(validateTranslationCorrection({original:"a",corrected:"b",locale:"hi",submittedByUser:true}).valid,true);assert.equal(validateTranslationCorrection({original:"a",corrected:"b",locale:"hi"}).trainingEligible,false);});

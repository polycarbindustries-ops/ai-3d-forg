const test = require("node:test");
const assert = require("node:assert/strict");
const { validateTranslationCorrection } = require("../../www/js/i18n/translationCorrection.js");
test("Task 170 user-translation-correction policy",()=>{assert.equal(validateTranslationCorrection({original:"a",corrected:"b",locale:"hi",submittedByUser:true}).valid,true);assert.equal(validateTranslationCorrection({original:"a",corrected:"b",locale:"hi"}).trainingEligible,false);});

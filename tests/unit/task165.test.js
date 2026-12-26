const test = require("node:test");
const assert = require("node:assert/strict");
const { scoreTranslationEvidence } = require("../../www/js/i18n/translationQuality.js");
test("Task 165 translation-quality-evaluation policy",()=>{assert.equal(scoreTranslationEvidence({humanReviewed:true,backTranslationMatch:true,meaningPreserved:true,localeCovered:true}).releaseEligible,true);assert.equal(scoreTranslationEvidence({}).releaseEligible,false);});

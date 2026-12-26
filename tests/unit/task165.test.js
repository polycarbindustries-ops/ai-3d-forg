import test from "node:test";
import assert from "node:assert/strict";
import { scoreTranslationEvidence } from "../../www/js/i18n/translationQuality.js";
test("Task 165 translation-quality-evaluation policy",()=>{assert.equal(scoreTranslationEvidence({humanReviewed:true,backTranslationMatch:true,meaningPreserved:true,localeCovered:true}).releaseEligible,true);assert.equal(scoreTranslationEvidence({}).releaseEligible,false);});

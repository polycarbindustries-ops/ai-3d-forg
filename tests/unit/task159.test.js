import test from "node:test";
import assert from "node:assert/strict";
import { validateTranslationRequest } from "../../www/js/i18n/translationContract.js";
test("Task 159 translation-provider-contract policy",()=>{assert.equal(validateTranslationRequest({text:"hello",sourceLocale:"en",targetLocale:"hi"}).valid,true);assert.equal(validateTranslationRequest({text:"x".repeat(12001),sourceLocale:"en",targetLocale:"hi"}).valid,false);});

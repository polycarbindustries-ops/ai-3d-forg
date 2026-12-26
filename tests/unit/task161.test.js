import test from "node:test";
import assert from "node:assert/strict";
import { classifyMixedLanguage } from "../../www/js/i18n/mixedLanguage.js";
test("Task 161 mixed-language-conversation policy",()=>{assert.equal(classifyMixedLanguage("Hello नमस्ते").mixed,true);assert.equal(classifyMixedLanguage("नमस्ते").mixed,false);});

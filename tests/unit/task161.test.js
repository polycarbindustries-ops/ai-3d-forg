const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyMixedLanguage } = require("../../www/js/i18n/mixedLanguage.js");
test("Task 161 mixed-language-conversation policy",()=>{assert.equal(classifyMixedLanguage("Hello नमस्ते").mixed,true);assert.equal(classifyMixedLanguage("नमस्ते").mixed,false);});

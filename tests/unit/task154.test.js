const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLanguageContext } = require("../../www/js/i18n/languageFoundation.js");
test("Task 154 multilingual-language-foundation policy",()=>{assert.deepEqual(resolveLanguageContext({requested:"hi-IN",defaultLocale:"en",supported:["hi-IN","en"]}).locale,"hi-IN");assert.equal(resolveLanguageContext({requested:"xx",defaultLocale:"en",supported:["en"]}).locale,"en");});

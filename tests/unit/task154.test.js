import test from "node:test";
import assert from "node:assert/strict";
import { resolveLanguageContext } from "../../www/js/i18n/languageFoundation.js";
test("Task 154 multilingual-language-foundation policy",()=>{assert.deepEqual(resolveLanguageContext({requested:"hi-IN",defaultLocale:"en",supported:["hi-IN","en"]}).locale,"hi-IN");assert.equal(resolveLanguageContext({requested:"xx",defaultLocale:"en",supported:["en"]}).locale,"en");});

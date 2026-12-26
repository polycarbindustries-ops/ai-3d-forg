import test from "node:test";
import assert from "node:assert/strict";
import { resolveLanguageFallback } from "../../www/js/i18n/languageFallback.js";
test("Task 164 language-fallback-policy policy",()=>{assert.deepEqual(resolveLanguageFallback({requested:"hi-IN",available:["hi","en"]}),{locale:"hi",fallback:true});assert.equal(resolveLanguageFallback({requested:"fr",available:["en"]}).locale,"en");});

import test from "node:test";
import assert from "node:assert/strict";
import { resolveLanguagePreference } from "../../www/js/i18n/languagePreferences.js";
test("Task 158 user-language-preferences policy",()=>{assert.deepEqual(resolveLanguagePreference({preferredLocale:"hi"},{ }),{locale:"hi",source:"profile"});assert.equal(resolveLanguagePreference({}, {locale:"fr"}).source,"request");});

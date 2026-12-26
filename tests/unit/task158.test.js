const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLanguagePreference } = require("../../www/js/i18n/languagePreferences.js");
test("Task 158 user-language-preferences policy",()=>{assert.deepEqual(resolveLanguagePreference({preferredLocale:"hi"},{ }),{locale:"hi",source:"profile"});assert.equal(resolveLanguagePreference({}, {locale:"fr"}).source,"request");});

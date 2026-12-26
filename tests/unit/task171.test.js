const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLocalizedAccessibility } = require("../../www/js/i18n/localizedAccessibility.js");
test("Task 171 localized-accessibility-policy policy",()=>{assert.equal(resolveLocalizedAccessibility({locale:"ar",fontScale:3}).direction,"rtl");assert.equal(resolveLocalizedAccessibility({fontScale:3}).fontScale,2);});

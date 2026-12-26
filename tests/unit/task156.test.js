const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLocale, SUPPORTED_LOCALES } = require("../../www/js/i18n/localeRegistry.js");
test("Task 156 locale-registry policy",()=>{assert.equal(resolveLocale("hi-IN"),"hi");assert.equal(resolveLocale("xx-YY"),"en");assert.ok(SUPPORTED_LOCALES.includes("ar"));});

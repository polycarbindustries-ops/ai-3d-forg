const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveTextDirection } = require("../../www/js/i18n/rtlLayout.js");
test("Task 162 right-to-left-layout-policy policy",()=>{assert.equal(resolveTextDirection("ar-SA"),"rtl");assert.equal(resolveTextDirection("hi-IN"),"ltr");});

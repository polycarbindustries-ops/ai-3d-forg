import test from "node:test";
import assert from "node:assert/strict";
import { resolveTextDirection } from "../../www/js/i18n/rtlLayout.js";
test("Task 162 right-to-left-layout-policy policy",()=>{assert.equal(resolveTextDirection("ar-SA"),"rtl");assert.equal(resolveTextDirection("hi-IN"),"ltr");});

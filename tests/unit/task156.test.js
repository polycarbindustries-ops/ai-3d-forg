import test from "node:test";
import assert from "node:assert/strict";
import { resolveLocale, SUPPORTED_LOCALES } from "../../www/js/i18n/localeRegistry.js";
test("Task 156 locale-registry policy",()=>{assert.equal(resolveLocale("hi-IN"),"hi");assert.equal(resolveLocale("xx-YY"),"en");assert.ok(SUPPORTED_LOCALES.includes("ar"));});

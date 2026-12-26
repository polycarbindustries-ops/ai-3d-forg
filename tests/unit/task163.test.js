const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLocalizedMessage } = require("../../www/js/i18n/localizationCatalog.js");
test("Task 163 localization-catalog policy",()=>{assert.equal(resolveLocalizedMessage({en:{hi:"Hello"},hi:{hi:"नमस्ते"}},"hi","hi-IN"),"नमस्ते");assert.equal(resolveLocalizedMessage({en:{x:"X"}},"missing","fr"),"missing");});

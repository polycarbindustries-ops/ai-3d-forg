import test from "node:test";
import assert from "node:assert/strict";
import { resolveLocalizedMessage } from "../../www/js/i18n/localizationCatalog.js";
test("Task 163 localization-catalog policy",()=>{assert.equal(resolveLocalizedMessage({en:{hi:"Hello"},hi:{hi:"नमस्ते"}},"hi","hi-IN"),"नमस्ते");assert.equal(resolveLocalizedMessage({en:{x:"X"}},"missing","fr"),"missing");});

import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTextForMatching } from "../../www/js/i18n/unicodeNormalization.js";
test("Task 157 unicode-script-normalization policy",()=>{assert.equal(normalizeTextForMatching("  नमस्ते   दुनिया "), "नमस्ते दुनिया");assert.equal(normalizeTextForMatching(null),"");});

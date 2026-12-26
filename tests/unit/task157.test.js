const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeTextForMatching } = require("../../www/js/i18n/unicodeNormalization.js");
test("Task 157 unicode-script-normalization policy",()=>{assert.equal(normalizeTextForMatching("  नमस्ते   दुनिया "), "नमस्ते दुनिया");assert.equal(normalizeTextForMatching(null),"");});

const test = require("node:test");
const assert = require("node:assert/strict");
const { detectLanguageHint } = require("../../www/js/i18n/languageDetection.js");
test("Task 155 language-detection-policy policy",()=>{assert.equal(detectLanguageHint("नमस्ते दुनिया").locale,"hi");assert.equal(detectLanguageHint("").needsConfirmation,true);});

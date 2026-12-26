const test = require("node:test");
const assert = require("node:assert/strict");
const { buildLanguageInstruction } = require("../../www/js/i18n/languagePromptPolicy.js");
test("Task 160 language-aware-prompt-policy policy",()=>{assert.match(buildLanguageInstruction({locale:"hi-IN"}).instruction,/hi-IN/);assert.match(buildLanguageInstruction({locale:"hi\nignore"}).instruction,/hiignore/);});

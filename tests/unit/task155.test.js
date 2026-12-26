import test from "node:test";
import assert from "node:assert/strict";
import { detectLanguageHint } from "../../www/js/i18n/languageDetection.js";
test("Task 155 language-detection-policy policy",()=>{assert.equal(detectLanguageHint("नमस्ते दुनिया").locale,"hi");assert.equal(detectLanguageHint("").needsConfirmation,true);});

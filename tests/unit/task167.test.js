const test = require("node:test");
const assert = require("node:assert/strict");
const { validateSpeechLocale } = require("../../www/js/i18n/speechLocale.js");
test("Task 167 speech-transcription-locale-contract policy",()=>{assert.equal(validateSpeechLocale({locale:"hi-IN",consent:true,audioDurationSeconds:10}).valid,true);assert.equal(validateSpeechLocale({locale:"en",audioDurationSeconds:10}).valid,false);});

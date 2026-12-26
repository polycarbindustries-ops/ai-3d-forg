import test from "node:test";
import assert from "node:assert/strict";
import { validateSpeechLocale } from "../../www/js/i18n/speechLocale.js";
test("Task 167 speech-transcription-locale-contract policy",()=>{assert.equal(validateSpeechLocale({locale:"hi-IN",consent:true,audioDurationSeconds:10}).valid,true);assert.equal(validateSpeechLocale({locale:"en",audioDurationSeconds:10}).valid,false);});

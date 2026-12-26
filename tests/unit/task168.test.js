const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveSpeechOutputLocale } = require("../../www/js/i18n/speechOutputLocale.js");
test("Task 168 speech-output-locale-policy policy",()=>{assert.equal(resolveSpeechOutputLocale({requestedLocale:"hi-IN",voiceLocales:["hi"]}).locale,"hi");assert.equal(resolveSpeechOutputLocale({requestedLocale:"xx",voiceLocales:[]}).available,false);});

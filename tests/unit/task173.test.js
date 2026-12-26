const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateMultilingualReadiness } = require("../../www/js/i18n/multilingualReadiness.js");
test("Task 173 multilingual-integration-readiness policy",()=>{assert.equal(evaluateMultilingualReadiness({detection:true,translation:true}).ready,false);assert.equal(evaluateMultilingualReadiness({detection:true,translation:true,localization:true,rtl:true,qualityTests:true,safetyReview:true,providerConfigured:true}).productionReady,false);});

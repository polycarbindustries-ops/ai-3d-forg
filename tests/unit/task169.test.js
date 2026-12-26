import test from "node:test";
import assert from "node:assert/strict";
import { validateLanguageMemory } from "../../www/js/i18n/languageMemoryPrivacy.js";
test("Task 169 language-memory-privacy policy",()=>{assert.equal(validateLanguageMemory({store:true}).allowed,false);assert.equal(validateLanguageMemory({store:true,explicitOptIn:true,retentionDays:90}).retentionDays,30);});

const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveDocumentationLocales } = require("../../www/js/i18n/documentationLocalization.js");
test("Task 172 documentation-localization-policy policy",()=>{assert.deepEqual(resolveDocumentationLocales({requested:["hi","fr"],published:["en","hi"]}).missing,["fr"]);assert.equal(resolveDocumentationLocales({requested:["hi","hi"],published:["hi"]}).locales.length,1);});

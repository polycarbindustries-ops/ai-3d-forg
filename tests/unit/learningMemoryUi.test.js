import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const shell=await readFile(new URL("../../www/js/prototype/prototypeShell.js",import.meta.url),"utf8");
test("assistant replies expose Helpful and Fix This controls",()=>{assert.match(shell,/textContent="Helpful"/);assert.match(shell,/textContent=m\.feedback==="fixed"\?"Correction saved ✓":"Fix This"/);});
test("learned memory panel supports edit and delete",()=>{assert.match(shell,/Learned Rules &amp; Memory/);assert.match(shell,/updateCorrection\(entry\.id/);assert.match(shell,/deleteCorrection\(entry\.id/);});
test("relevant local corrections are injected into outbound cloud context",()=>{assert.match(shell,/selectRelevantCorrections\(value,await listCorrections\(\),3\)/);assert.match(shell,/requestMessages\[lastUser\]\.content\+="\\\\n\\\\n"\+memoryContext/);});
test("simple local intent is routed before provider request",()=>{assert.match(shell,/if\(localRoute\.handled\)\{/);assert.match(shell,/no API call made/);});
test("local memory panel and feedback remain device-local",()=>{assert.match(shell,/Stored only on this device/);assert.match(shell,/saveCorrection\(\{context,answer:message\.content,correction,rule:correction\}\)/);});

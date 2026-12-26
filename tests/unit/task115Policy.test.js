import test from "node:test";
import assert from "node:assert/strict";
// Task 115: message-composer-validation. Draft-only deterministic policy foundation.
export function validateComposerText(value,max=12000){if(typeof value!=='string')return {ok:false,reason:'not_text'};const text=value.trim();if(!text)return {ok:false,reason:'empty'};if(text.length>max)return {ok:false,reason:'too_long'};return {ok:true,text}}
test("Task 115 contract",()=>{assert.equal(validateComposerText('  hi ').text,'hi');assert.equal(validateComposerText(' ').reason,'empty');assert.equal(validateComposerText('x'.repeat(5),4).ok,false);});

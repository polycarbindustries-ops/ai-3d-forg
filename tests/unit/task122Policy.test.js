import test from "node:test";
import assert from "node:assert/strict";
// Task 122: attachment-metadata-contract. Draft-only deterministic policy foundation.
export function normalizeAttachment(a){if(!a||typeof a.id!=='string'||typeof a.name!=='string'||typeof a.mime!=='string'||!Number.isSafeInteger(a.size)||a.size<0)throw new TypeError('invalid attachment');return {id:a.id,name:a.name.slice(0,180),mime:a.mime.toLowerCase(),size:a.size,scanStatus:'pending'}}
test("Task 122 contract",()=>{assert.equal(normalizeAttachment({id:'1',name:'x',mime:'IMAGE/PNG',size:3}).mime,'image/png');assert.equal(normalizeAttachment({id:'1',name:'x',mime:'x',size:3}).scanStatus,'pending');assert.throws(()=>normalizeAttachment({}));});

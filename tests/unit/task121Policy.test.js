import test from "node:test";
import assert from "node:assert/strict";
// Task 121: file-type-allowlist. Draft-only deterministic policy foundation.
const ALLOWED=new Set(['image/png','image/jpeg','image/webp','model/gltf+json','model/gltf-binary','application/pdf','text/plain']);
export function isAllowedMime(mime){return typeof mime==='string'&&ALLOWED.has(mime.toLowerCase())}
test("Task 121 contract",()=>{assert.equal(isAllowedMime('image/png'),true);assert.equal(isAllowedMime('application/x-executable'),false);assert.equal(isAllowedMime('IMAGE/PNG'),true);});

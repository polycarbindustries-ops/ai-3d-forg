import test from "node:test";
import assert from "node:assert/strict";
// Task 123: safe-preview-policy. Draft-only deterministic policy foundation.
export function previewMode({mime='',scanStatus='pending'}={}){if(scanStatus!=='clean')return 'blocked';if(mime.startsWith('image/'))return 'image';if(mime==='application/pdf'||mime==='text/plain')return 'document';return 'download_only'}
test("Task 123 contract",()=>{assert.equal(previewMode({mime:'image/png',scanStatus:'clean'}),'image');assert.equal(previewMode({mime:'image/png'}),'blocked');assert.equal(previewMode({mime:'model/gltf-binary',scanStatus:'clean'}),'download_only');});

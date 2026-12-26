import test from "node:test";
import assert from "node:assert/strict";
// Task 105: privacy-redaction-layer. Deterministic, draft-only policy test.
export function redactPrivateText(text=''){return String(text).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[EMAIL]').replace(/\b\d{10,16}\b/g,'[NUMBER]').replace(/(api[_-]?key|token|password)\s*[:=]\s*\S+/gi,'$1=[REDACTED]')}
test("Task 105 policy contract",()=>{assert.equal(redactPrivateText('mail a@b.com').includes('a@b.com'),false);assert.equal(redactPrivateText('api_key=secret').includes('secret'),false);});

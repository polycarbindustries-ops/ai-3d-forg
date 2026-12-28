import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const integration=readFileSync(new URL("../../www/js/prototype/agentResearchIntegration.js",import.meta.url),"utf8");
const styles=readFileSync(new URL("../../www/css/prototype-shell.css",import.meta.url),"utf8");

test("AI Agents workspace exposes a distinct Live Research action",()=>{
  assert.match(integration,/id="titanResearchLive"[^>]*>Live Research/);
  assert.match(integration,/\/api\/research\/live/);
});
test("Live Research uses authenticated API client and displays source links",()=>{
  assert.match(integration,/import \{apiFetch\}/);
  assert.match(integration,/target="_blank"/);
  assert.match(integration,/noopener noreferrer/);
});
test("main workspace reserves space above fixed mobile navigation",()=>{
  assert.match(styles,/\.main-content\s*\{[^}]*padding-bottom:\s*calc\(96px\s*\+\s*env\(safe-area-inset-bottom\)\)/);
});

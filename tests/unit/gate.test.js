import test from "node:test";
import assert from "node:assert/strict";
import { createGate } from "../../server/security/gate.js";
import { streamGeminiReply } from "../../server/ai/geminiProvider.js";

const code = "a-long-test-code";
const req = (auth = `Bearer ${code}`) => ({ headers: { authorization: auth }, socket: { remoteAddress: "1.1.1.1" } });

test("gate fails closed without a configured code", () => {
  assert.equal(createGate({}).authorize(req()).status, 503);
});

test("gate rejects wrong codes and then slows guessing", () => {
  const gate = createGate({ TITAN_ACCESS_CODE: code });
  for (let i = 0; i < 5; i++) assert.equal(gate.authorize(req("Bearer no")).status, 401);
  assert.equal(gate.authorize(req("Bearer no")).status, 429);
});

test("gate enforces minute and daily limits", () => {
  let time = 0;
  const gate = createGate({ TITAN_ACCESS_CODE: code, TITAN_RATE_PER_MINUTE: "2", TITAN_DAILY_LIMIT: "3" }, () => time);
  assert.equal(gate.authorize(req()).ok, true);
  assert.equal(gate.authorize(req()).ok, true);
  assert.equal(gate.authorize(req()).code, "RATE_LIMITED");
  time = 61000;
  assert.equal(gate.authorize(req()).ok, true);
  assert.equal(gate.authorize(req()).code, "DAILY_LIMIT");
});

test("emergency stop blocks calls, including the environment switch", () => {
  const gate = createGate({ TITAN_ACCESS_CODE: code });
  gate.setStopped(true);
  assert.equal(gate.authorize(req()).code, "EMERGENCY_STOP");
  gate.setStopped(false);
  assert.equal(gate.authorize(req()).ok, true);
  assert.equal(createGate({ TITAN_ACCESS_CODE: code, TITAN_EMERGENCY_STOP: "1" }).authorize(req()).code, "EMERGENCY_STOP");
});

test("streaming keeps Hindi text intact across split chunks", async () => {
  const bytes = new TextEncoder().encode(
    `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "नमस्ते" }] } }] })}\n\n`);
  async function* body() { for (let i = 0; i < bytes.length; i += 5) yield bytes.slice(i, i + 5); }
  let text = "";
  await streamGeminiReply({ messages: [{ role: "user", content: "hi" }] }, (d) => { text += d; },
    { GEMINI_API_KEY: "k" }, async () => ({ ok: true, body: body() }));
  assert.equal(text, "नमस्ते");
});

import test from "node:test";
import assert from "node:assert/strict";
import { createGate, MIN_CODE_LENGTH } from "../../server/security/gate.js";

const code = "a-long-owner-access-code";
const request = (authorization = `Bearer ${code}`, forwarded = "203.0.113.99") => ({
  headers: { authorization, "x-forwarded-for": forwarded },
  socket: { remoteAddress: "127.0.0.1" }
});

test("fails closed when the owner access code is missing or too short", () => {
  assert.equal(MIN_CODE_LENGTH, 16);
  assert.equal(createGate({}).authorize(request()).code, "ACCESS_CODE_NOT_CONFIGURED");
  assert.equal(createGate({ TITAN_ACCESS_CODE: "short" }).authorize(request()).status, 503);
});

test("accepts only the correct bearer code", () => {
  const gate = createGate({ TITAN_ACCESS_CODE: code });
  assert.equal(gate.authorize(request()).ok, true);
  assert.equal(gate.authorize(request("wrong")).status, 401);
});

test("trims surrounding whitespace and rejects whitespace-only owner codes", () => {
  const normalized = createGate({ TITAN_ACCESS_CODE: "  " + code + "  " });
  assert.equal(normalized.authorize(request()).ok, true);
  const whitespaceOnly = createGate({ TITAN_ACCESS_CODE: "                    " });
  assert.equal(whitespaceOnly.authorize(request()).code, "ACCESS_CODE_NOT_CONFIGURED");
});

test("limits failed code attempts and ignores spoofed forwarded IP", () => {
  const gate = createGate({ TITAN_ACCESS_CODE: code });
  for (let i = 0; i < 5; i++) assert.equal(gate.authorize(request("Bearer wrong", `spoof-${i}`)).status, 401);
  assert.equal(gate.authorize(request("Bearer wrong", "different-spoof")).status, 429);
});

test("enforces per-minute and daily request budgets", () => {
  let time = Date.UTC(2026, 0, 1, 0, 0, 0);
  const gate = createGate({ TITAN_ACCESS_CODE: code, TITAN_RATE_PER_MINUTE: "2", TITAN_DAILY_LIMIT: "3" }, () => time);
  assert.equal(gate.authorize(request()).ok, true);
  assert.equal(gate.authorize(request()).ok, true);
  assert.equal(gate.authorize(request()).code, "RATE_LIMITED");
  time += 61000;
  assert.equal(gate.authorize(request()).ok, true);
  assert.equal(gate.authorize(request()).code, "DAILY_LIMIT");
  time += 86400000;
  assert.equal(gate.authorize(request()).ok, true);
});

test("emergency stop blocks requests and cannot be bypassed by an env override", () => {
  const gate = createGate({ TITAN_ACCESS_CODE: code });
  gate.setStopped(true);
  assert.equal(gate.authorize(request()).code, "EMERGENCY_STOP");
  gate.setStopped(false);
  assert.equal(gate.authorize(request()).ok, true);
  assert.equal(createGate({ TITAN_ACCESS_CODE: code, TITAN_EMERGENCY_STOP: "1" }).authorize(request()).code, "EMERGENCY_STOP");
});

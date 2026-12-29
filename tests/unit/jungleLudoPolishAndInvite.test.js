import test from "node:test";
import assert from "node:assert/strict";
import {
  createJungleInviteLink, parseJungleInviteRoomCode, getPawnHeadingAngle,
  getActiveTurnPulse, getVictoryCelebrationState
} from "../../www/js/jungleLudo/junglePolish.js";

test("invite URL encodes a sanitized room code without credentials", () => {
  assert.equal(createJungleInviteLink(" ab-12 "), "https://polycarbindustries-ops.github.io/ai-3d-forg/jungle-ludo/?room=AB12");
  assert.equal(new URL(createJungleInviteLink("AB12")).searchParams.has("sessionToken"), false);
});

test("invite URL rejects invalid room codes", () => {
  assert.throws(() => createJungleInviteLink("ABC"), /valid 4–6 character room code/);
  assert.throws(() => createJungleInviteLink("TOOLONG7"), /valid 4–6 character room code/);
});

test("invite parser sanitizes valid room query and ignores invalid or missing values", () => {
  assert.equal(parseJungleInviteRoomCode("?room=ab-12"), "AB12");
  assert.equal(parseJungleInviteRoomCode("?room=ABC"), "");
  assert.equal(parseJungleInviteRoomCode("?other=AB12"), "");
  assert.equal(parseJungleInviteRoomCode("?room=%3Cscript%3E"), "");
});

test("invite parser never reads or returns session token data", () => {
  assert.equal(parseJungleInviteRoomCode("?room=AB12&sessionToken=secret"), "AB12");
});

test("pawn heading follows north, east, south and west board segments", () => {
  assert.equal(getPawnHeadingAngle({ x: 0, z: 0 }, { x: 0, z: 1 }), 0);
  assert.equal(getPawnHeadingAngle({ x: 0, z: 0 }, { x: 1, z: 0 }), Math.PI / 2);
  assert.equal(getPawnHeadingAngle({ x: 0, z: 0 }, { x: 0, z: -1 }), Math.PI);
  assert.equal(getPawnHeadingAngle({ x: 0, z: 0 }, { x: -1, z: 0 }), -Math.PI / 2);
});

test("pawn heading handles missing, unchanged and malformed positions safely", () => {
  assert.equal(getPawnHeadingAngle(null, { x: 1, z: 1 }), 0);
  assert.equal(getPawnHeadingAngle({ x: 1, z: 1 }, { x: 1, z: 1 }), 0);
  assert.equal(getPawnHeadingAngle({ x: "bad", z: 0 }, { x: 1, z: 1 }), 0);
});

test("active-turn pulse remains within a normalized breathing range", () => {
  for (const time of [0, 0.25, 0.5, 0.75, 1, 5.25]) {
    const value = getActiveTurnPulse(time);
    assert.ok(value >= 0 && value <= 1);
  }
  assert.equal(getActiveTurnPulse(0), 0.5);
});

test("victory celebration accelerates crown spin and progresses particles", () => {
  assert.deepEqual(getVictoryCelebrationState(false, 0.7), { active: false, crownSpinMultiplier: 1, particleProgress: 0 });
  assert.deepEqual(getVictoryCelebrationState(true, 0.7), { active: true, crownSpinMultiplier: 3.25, particleProgress: 0.5 });
  assert.equal(getVictoryCelebrationState(true, 5).particleProgress, 1);
});

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round } from "../lib/game/arcade";

test("gold drift doubles the score and adds time", () => {
  const r = new Round();
  r.tick(3);
  r.smash(1, 1, true);
  assert.equal(r.time, 57 + r.rules.secondsPerPalm);
  assert.equal(r.score, 2000);
  assert.equal(r.coins, 5);
});
test("chain caps at 5x and expires after four seconds", () => {
  const r = new Round();
  r.smash(10, 0, false);
  assert.equal(r.multiplier, 5);
  r.tick(4);
  const before = r.score;
  r.time = 30;
  r.smash(1, 0, false);
  assert.equal(r.score - before, 500);
  r.tick(4.01);
  assert.equal(r.chain, 0);
  assert.equal(r.longest, 11);
});
test("unprotected crash resets combo and costs four seconds", () => {
  const r = new Round();
  r.smash(2, 0, false);
  assert.equal(r.crash(), false);
  assert.equal(r.chain, 0);
  assert.equal(r.time, 56);
  r.tick(55);
  r.crash();
  assert.equal(r.time, 0);
});
for (const kind of ["Shield", "Nitro", "Blast"] as const) {
  test(kind + " protects against patrols until expiry", () => {
    const r = new Round();
    r.pickup(kind);
    assert.equal(r.crash(), true);
    assert.equal(r.time, 60);
    assert.equal(r.score, 2500);
    r.tick(9);
    assert.equal(r.crash(), false);
    assert.equal(r.score, 2500);
  });
}

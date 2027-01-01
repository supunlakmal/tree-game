import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round, nextTarget } from "../lib/game/arcade";
import { PATROL_SPEED_STEP, levelAt } from "../lib/game/levels";

function at(level: number) {
  const r = new Round();
  r.level = level;
  r.rules = levelAt(level);
  return r;
}
const wreck = (r: Round) => {
  r.pickup("Shield");
  r.crash();
};

test("clearing a goal pays time, score and coins", () => {
  const r = new Round();
  r.smash(7, 0, false);
  const { score, coins, time } = r;
  assert.equal(r.level, 1);
  r.smash(1, 0, false);
  assert.equal(r.level, 2);
  assert.equal(r.time - time, 11);
  assert.equal(r.score - score, 300 + 1000);
  assert.equal(r.coins - coins, 1 + 6);
  assert.equal(r.progress, 0);
});
test("one event clears at most one level and drops the surplus", () => {
  const r = new Round();
  r.smash(60, 0, false);
  assert.equal(r.level, 2);
  assert.equal(r.progress, 0);
});
test("an earlier chain does not count towards a chain goal", () => {
  const r = at(2);
  r.smash(12, 0, false);
  assert.equal(r.level, 3);
  assert.equal(r.chain, 12);
  assert.equal(r.progress, 0);
  r.smash(5, 0, false);
  assert.equal(r.level, 3);
  r.smash(1, 0, false);
  assert.equal(r.level, 4);
});
test("a broken chain resets a chain goal", () => {
  const r = at(3);
  r.smash(5, 0, false);
  r.tick(4.1);
  assert.equal(r.progress, 0);
});
test("drift, gold and wreck goals only move on their own event", () => {
  const drift = at(4);
  drift.smash(5, 5, false);
  wreck(drift);
  assert.equal(drift.progress, 0);
  drift.smash(5, 0, true);
  assert.equal(drift.level, 5);

  const patrol = at(11);
  assert.equal(patrol.rules.goal.kind, "wreck");
  patrol.smash(9, 2, true);
  patrol.crash();
  assert.equal(patrol.progress, 0);
  wreck(patrol);
  wreck(patrol);
  assert.equal(patrol.level, 12);

  const gold = at(6);
  gold.smash(9, 1, true);
  assert.equal(gold.progress, 1);
  gold.smash(1, 1, false);
  assert.equal(gold.level, 7);
});
test("palms buy less time at higher levels", () => {
  const r = at(4);
  r.smash(2, 0, false);
  assert.equal(r.time, 61.6);
  assert.match(r.message, /\+1\.6s$/);
});
test("difficulty stays within its caps", () => {
  let seconds = Infinity;
  for (let n = 1; n <= 50; n++) {
    const l = levelAt(n);
    assert.ok(l.goal.target >= 1 && l.goal.target <= 40);
    assert.ok(l.secondsPerPalm >= 0.15 && l.secondsPerPalm <= seconds);
    assert.ok(l.patrols <= 3);
    assert.equal(l.goal.kind === "boss", n % 5 === 0);
    if (l.goal.kind === "boss") assert.ok(l.goal.target >= 3 && l.goal.target <= 6);
    assert.ok(l.patrolSpeed + PATROL_SPEED_STEP * 2 < 180);
    if (l.goal.kind === "wreck") assert.ok(l.patrols > 0);
    assert.ok(l.bonusSeconds >= 2 && l.bonusSeconds <= 10);
    if (n <= 7) assert.equal(l.bonusSeconds, 10);
    seconds = l.secondsPerPalm;
  }
});
test("the last ten seconds tick once each", () => {
  const r = new Round();
  for (let i = 0; i < 60 * 61; i++) r.tick(1 / 60);
  assert.equal(r.time, 0);
  assert.equal(r.cues.filter((c) => c.kind === "tick").length, 10);
});
test("the same events always give the same run", () => {
  const play = () => {
    const r = new Round();
    for (let i = 0; i < 400; i++) {
      r.tick(0.2);
      if (i % 3 === 0) r.smash(1 + (i % 2), i % 7 ? 0 : 1, i % 5 === 0);
      if (i % 40 === 0) wreck(r);
    }
    return r;
  };
  assert.deepEqual(play().hud(), play().hud());
  assert.ok(play().level > 3);
});
test("the result points at the closest target", () => {
  const r = new Round();
  r.smash(7, 0, false);
  assert.equal(nextTarget(r.hud(), 1, []), "1 palm from Level 2");
  assert.equal(nextTarget(r.hud(), 199, []), "1 coin to Neon City");
  assert.equal(
    nextTarget(r.hud(), 299, ["Neon City"]),
    "1 coin to Viper RS",
  );
});

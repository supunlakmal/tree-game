import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round } from "../lib/game/arcade";
import { levelAt } from "../lib/game/levels";

function fight(level = 5) {
  const r = new Round();
  r.level = level;
  r.rules = levelAt(level);
  return r;
}
test("bosses need 3 hits, then one more each time up to 6", () => {
  assert.deepEqual(
    [5, 10, 15, 20, 25, 50].map((n) => levelAt(n).goal.target),
    [3, 4, 5, 6, 6, 6],
  );
});
test("the goals between bosses still take turns", () => {
  assert.deepEqual(
    [6, 7, 8, 9, 11, 12, 13, 14].map((n) => levelAt(n).goal.kind),
    ["gold", "chain", "palms", "drift", "wreck", "gold", "chain", "palms"],
  );
});
test("a protected hit damages the boss and opens a safe period", () => {
  const r = fight();
  r.pickup("Shield");
  assert.equal(r.strikeBoss(), true);
  assert.equal(r.progress, 1);
  assert.equal(r.time, 64);
  assert.equal(r.bossSafe, 2.5);
});
test("an unprotected hit costs time and does no damage", () => {
  const r = fight();
  assert.equal(r.strikeBoss(), false);
  assert.equal(r.progress, 0);
  assert.equal(r.time, 56);
  assert.ok(r.bossSafe > r.elapsed);
});
test("wrecking ordinary patrols does not hurt the boss", () => {
  const r = fight();
  r.pickup("Shield");
  r.crash();
  assert.equal(r.progress, 0);
});
test("beating the boss pays the level and boss rewards once", () => {
  const r = fight();
  r.pickup("Shield");
  for (let i = 0; i < 3; i++) r.strikeBoss();
  assert.equal(r.level, 6);
  assert.equal(r.score, 5000 + 5000);
  assert.equal(r.coins, 25 + 10);
  assert.equal(r.time, 60 + 3 * 4 + 10);
  assert.equal(r.wrecks, 1);
  assert.equal(r.progress, 0);
});

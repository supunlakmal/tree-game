import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round } from "../lib/game/arcade";
import { planWorld } from "../lib/game/levels";

const plan = (world: number) =>
  planWorld(world, { seed: 3, rule: "classic", hard: false })[2];

function fight(world = 2) {
  const r = new Round(3);
  r.world = world;
  r.level = world * 3;
  r.levels = planWorld(world, { seed: 3, rule: "classic", hard: false });
  r.rules = r.levels[2];
  r.tick(20);
  return r;
}
test("every second world ends with a boss, and they take turns", () => {
  assert.deepEqual(
    [2, 4, 6, 8].map((n) => plan(n).goal.boss),
    ["charger", "bomber", "twins", "charger"],
  );
  for (const n of [1, 3, 5]) assert.equal(plan(n).goal.boss, undefined);
});
test("bosses take 3 to 6 hits, and twins share them evenly", () => {
  for (let n = 2; n <= 40; n += 2) {
    const { target, boss } = plan(n).goal;
    assert.ok(target >= 3 && target <= 6);
    if (boss === "twins") assert.equal(target % 2, 0);
  }
});
test("a protected hit damages the boss and pays time", () => {
  const r = fight();
  r.pickup("Shield");
  assert.equal(r.strikeBoss(), true);
  assert.equal(r.progress, 1);
  assert.equal(r.time, 44);
});
test("an unprotected hit costs time and does no damage", () => {
  const r = fight();
  assert.equal(r.strikeBoss(), false);
  assert.equal(r.progress, 0);
  assert.equal(r.time, 36);
});
test("wrecking ordinary patrols does not hurt the boss", () => {
  const r = fight();
  r.pickup("Shield");
  r.crash();
  assert.equal(r.progress, 0);
});
test("beating the boss clears the world and pays once", () => {
  const r = fight();
  r.pickup("Shield");
  for (let i = 0; i < 9; i++) if (!r.resting) r.strikeBoss();
  assert.equal(r.resting, true);
  assert.equal(r.wrecks, 1);
  assert.equal(r.visits.length, 1);
  assert.ok(r.score >= 5000 + 6000);
  assert.equal(r.coins, 25 + 5 + 6);
});
test("a mine costs three seconds unless shielded", () => {
  const r = fight();
  assert.equal(r.mine(), true);
  assert.equal(r.time, 37);
  r.pickup("Shield");
  assert.equal(r.mine(), false);
  assert.equal(r.time, 37);
});

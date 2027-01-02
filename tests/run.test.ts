import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Vector3 } from "three";
import { PalmField } from "../lib/game/environment";
import { scenes } from "../lib/game/scenes";
import { replayRun } from "../lib/game/submission";
import { drive } from "./driver";

// Whole runs played by an automatic driver, good and casual, on both kinds of
// portals. Limits are wide, as the exact numbers change with every tuning.
const runs = [
  { world: 0, seed: 11, good: false, doors: "normal" },
  { world: 3, seed: 222, good: false, doors: "hard" },
  { world: 0, seed: 3333, good: true, doors: "normal" },
  { world: 5, seed: 44444, good: true, doors: "hard" },
] as const;
const played = runs.map((options) => {
  let most = 0;
  let clock = 0;
  const seen = new Set<string>();
  const result = drive({
    ...options,
    watch: ({ round, car }) => {
      most = Math.max(most, car.jumpHeight);
      clock = Math.max(clock, round.time);
      seen.add(round.rule);
    },
  });
  return { options, ...result, most, clock, seen };
});

test("the server works out exactly the same run", () => {
  for (const { options, sim, round } of played) {
    const again = replayRun({
      world: options.world,
      car: options.good ? 1 : 0,
      seed: options.seed,
      reduce: false,
      inputs: sim.inputs,
    })!;
    assert.ok(again);
    assert.equal(again.score, round.score);
    assert.equal(again.level, round.level);
    assert.equal(again.coins, round.coins);
    assert.deepEqual(again.visits, round.visits);
    const other = replayRun({
      world: options.world,
      car: options.good ? 1 : 0,
      seed: options.seed + 1,
      reduce: false,
      inputs: sim.inputs,
    });
    assert.ok(!other || other.score !== round.score);
  }
});
test("runs have a fair length and no level drags on", () => {
  for (const { options, round, laps, clock } of played) {
    assert.ok(clock <= 60);
    assert.ok(round.elapsed > 90 && round.elapsed < 660, String(round.elapsed));
    assert.ok(round.level >= 4, JSON.stringify(options));
    for (const lap of laps)
      assert.ok(lap.seconds < 90, lap.kind + " " + lap.seconds);
    assert.equal(round.hard, options.doors === "hard");
  }
});
test("the rule follows the place on screen", () => {
  for (const { seen, round, sim } of played) {
    assert.ok(seen.size >= 2);
    assert.equal(round.rule, scenes[round.place].rule);
    assert.equal(sim.trip.place, round.place);
    assert.equal(sim.car.ice, round.rule === "ice");
  }
});
test("trees grow back, but not next to the car", () => {
  const field = new PalmField(0);
  const before = field.positions.length;
  const driver = new Vector3(0, 0, 1000);
  const inside = field as unknown as { trees: { position: Vector3 }[] };
  inside.trees = [];
  field.regrow(driver);
  assert.ok(field.positions.length > before * 0.95);
  assert.ok(field.positions.every((p) => p.distanceTo(driver) > 200));
});
test("a rich place has about twice the gold", () => {
  const field = new PalmField(0);
  const gold = () =>
    (
      field as unknown as { trees: { userData: { gold: boolean } }[] }
    ).trees.filter(({ userData }) => userData.gold).length;
  const few = gold();
  field.enrich(true);
  assert.ok(gold() > few * 1.7 && gold() < few * 2.3);
  field.enrich(false);
  assert.equal(gold(), few);
});

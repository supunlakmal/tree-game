import { test } from "node:test";
import { strict as assert } from "node:assert";
import { defaultProfile } from "../lib/game/arcade";
import { equip, importProfile, settleRun } from "../lib/game/progress";
import {
  packKeys,
  parseSubmission,
  replayRun,
  unpackKeys,
} from "../lib/game/submission";
import { Simulation } from "../lib/game/simulation";

function record(world = 0, car = 0, reduce = false) {
  const sim = new Simulation({ world, car, seed: 7, reduce });
  for (let t = 0; sim.round.time > 0; t++) {
    const beat = Math.floor(t / 6) % 26;
    // Drive for twenty seconds, then let the clock run out.
    sim.keyState[38] = t < 1200;
    sim.keyState[39] = t < 1200 && beat < 7;
    sim.keyState[37] = t < 1200 && beat >= 13 && beat < 20;
    sim.step();
  }
  return { world, car, seed: 7, reduce, inputs: sim.inputs, score: sim.round.score };
}
const run = record();

test("a run replays to the same score from packed keys", () => {
  const inputs = unpackKeys(packKeys(run.inputs))!;
  assert.deepEqual(inputs, run.inputs);
  assert.ok(run.score > 0);
  assert.equal(replayRun({ ...run, inputs })!.score, run.score);
  assert.ok(JSON.stringify(packKeys(run.inputs)).length < 3000);
});
test("cut, padded and edited runs do not pass as the original", () => {
  assert.equal(replayRun({ ...run, inputs: run.inputs.slice(0, -60) }), null);
  assert.equal(replayRun({ ...run, inputs: [...run.inputs, 0] }), null);
  const other = replayRun({ ...run, inputs: run.inputs.map(() => 0) });
  assert.ok(other === null || other.score === 0);
});
test("malformed submissions are refused", () => {
  const good = { rules: 2, world: 0, car: 0, seed: 5, reduce: false, keys: [1, 5] };
  assert.ok(parseSubmission(good));
  for (const bad of [
    null,
    {},
    { ...good, world: 9 },
    { ...good, car: -1 },
    { ...good, reduce: 1 },
    { ...good, seed: 0 },
    { ...good, seed: 1.5 },
    { ...good, seed: 2 ** 31 },
    { ...good, seed: "7" },
    { ...good, seed: undefined },
    { ...good, keys: [1] },
    { ...good, keys: [256, 1] },
    { ...good, keys: [1, 0] },
    { ...good, keys: [1, 1.5] },
    { ...good, keys: [1, 1e9] },
    { ...good, keys: "1,5" },
  ])
    assert.equal(parseSubmission(bad), null, JSON.stringify(bad));
});
test("settling a run adds coins once and keeps the best score", () => {
  const stats = { ...replayRun(run)!, coins: 12, visits: [] };
  const { profile, earned, missionCoins } = settleRun(
    { ...defaultProfile, best: 9e9 },
    stats,
    "2027-01-02",
  );
  assert.equal(profile.coins, earned);
  assert.equal(earned, 12 + missionCoins);
  assert.equal(profile.best, 9e9);
});
test("new stars are kept and paid once, and old profiles still load", () => {
  const visit = { place: 4, stars: 2, fast: true, chain: true, clean: false };
  const stats = { ...replayRun(run)!, coins: 0, visits: [visit] };
  const old = { ...defaultProfile, stars: undefined } as never;
  const first = settleRun(old, stats, "2027-01-02");
  assert.equal(first.profile.stars[4], 2);
  assert.equal(first.newStars, 2);
  const again = settleRun(first.profile, stats, "2027-01-02");
  assert.equal(again.newStars, 0);
  assert.equal(again.profile.stars[4], 2);
  const better = { ...stats, visits: [{ ...visit, stars: 3 }, visit] };
  const third = settleRun(again.profile, better, "2027-01-02");
  assert.equal(third.newStars, 1);
  assert.equal(third.profile.stars[4], 3);
});
test("only owned items can be equipped", () => {
  assert.equal(equip(defaultProfile, { car: 2, world: 3 }).car, 0);
  assert.equal(equip(defaultProfile, { paint: 2 }).paint, 2);
  assert.equal(equip(defaultProfile, { paint: 99, car: "x" }).paint, 0);
});
test("imported progress keeps real items and drops nonsense", () => {
  const p = importProfile({
    coins: 1e12,
    owned: ["Viper RS", "Tank"],
    car: 1,
    world: 77,
    best: -4,
    evil: "x",
  });
  assert.equal(p.coins, 5000);
  assert.deepEqual(p.owned, ["Comet GT", "Viper RS", "Tropical Sunset"]);
  assert.equal(p.car, 1);
  assert.equal(p.world, 0);
  assert.equal(p.best, 0);
  assert.ok(!("evil" in p));
  for (const junk of [null, 5, "x", [], { owned: "all", coins: "9" }])
    assert.equal(importProfile(junk).coins, 0);
  // Profiles from before purchases existed are upgraded on the way in.
  assert.ok(importProfile({ coins: 60 }).owned.includes("Neon City"));
});

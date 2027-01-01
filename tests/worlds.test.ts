import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round, worlds } from "../lib/game/arcade";
import * as rules from "../lib/game/worldRules";

const gap = (a: { x: number; y: number; z: number }, b: typeof a) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test("world numbers match the world list", () => {
  assert.equal(worlds[rules.NEON].name, "Neon City");
  assert.equal(worlds[rules.DESERT].name, "Arabian Desert");
  assert.equal(worlds[rules.ICE].name, "Frozen Wilderness");
  assert.equal(worlds[rules.LAVA].name, "Volcanic Island");
  assert.equal(worlds[rules.MOON].name, "Low-Gravity Moon");
  assert.equal(rules.worldHints.length, worlds.length);
});
test("storms last eight seconds of every thirty, only in the desert", () => {
  let steps = 0;
  for (let t = 0; t < 30; t += 0.01) if (rules.stormAt(rules.DESERT, t) > 0) steps++;
  assert.ok(Math.abs(steps / 100 - 8) < 0.05);
  assert.equal(rules.stormAt(rules.DESERT, rules.STORM.warn), 0);
  assert.equal(rules.stormAt(rules.DESERT, 25), 1);
  assert.equal(rules.stormAt(rules.DESERT, 55), 1);
  for (const w of [0, 1, 3, 4, 5]) assert.equal(rules.stormAt(w, 25), 0);
  assert.equal(rules.windAt(rules.DESERT, 25), -rules.windAt(rules.DESERT, 55));
});
test("pads and lava stay clear of the start, palms and each other", () => {
  const palms = Array.from({ length: 1000 }, (_, i) => {
    const z = 1 - (2 * i + 1) / 1000;
    const ring = Math.sqrt(1 - z * z) * 1000;
    return { x: ring * Math.cos(i * 2.4), y: ring * Math.sin(i * 2.4), z: z * 1000 };
  });
  for (const world of [rules.NEON, rules.LAVA]) {
    const spots = rules.spotsFor(world, palms);
    assert.ok(spots.length > 100, String(spots.length));
    assert.deepEqual(spots, rules.spotsFor(world, palms));
    spots.forEach((spot, i) => {
      assert.ok(gap(spot, { x: 0, y: 0, z: 1000 }) >= 140);
      assert.ok(palms.every((palm) => gap(spot, palm) >= 30));
      assert.ok(spots.every((other, j) => i === j || gap(spot, other) >= 75));
    });
  }
  assert.equal(rules.spotsFor(0, palms).length, 0);
});
test("lava costs time unless shielded", () => {
  const r = new Round();
  assert.equal(r.burn(), true);
  assert.equal(r.time, 58);
  r.pickup("Shield");
  assert.equal(r.burn(), false);
  assert.equal(r.time, 58);
});
test("a boost pad does not protect against patrols", () => {
  const r = new Round();
  r.surge();
  assert.equal(r.surgeUntil, 1.2);
  assert.equal(r.crash(), false);
});
test("moon landings add their distance score", () => {
  const r = new Round();
  r.land(1500);
  assert.equal(r.score, 1500);
  assert.equal(r.time, 65);
});

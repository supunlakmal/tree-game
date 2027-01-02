import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round, worlds } from "../lib/game/arcade";
import { scenes } from "../lib/game/scenes";
import * as rules from "../lib/game/worldRules";

const gap = (a: { x: number; y: number; z: number }, b: typeof a) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test("the bought worlds drive as the garage says", () => {
  assert.deepEqual(
    worlds.slice(1).map((_, i) => scenes[i + 1].rule),
    ["pads", "storm", "ice", "lava", "jumps"],
  );
  assert.equal(rules.worldHints.length, worlds.length);
});
test("storms come and go, only where there is sand", () => {
  let steps = 0;
  for (let t = 0; t < 22; t += 0.01) if (rules.stormAt("storm", t) > 0) steps++;
  assert.ok(Math.abs(steps / 100 - 8) < 0.05);
  assert.equal(rules.stormAt("storm", rules.STORM.warn), 0);
  assert.equal(rules.stormAt("storm", 14), 1);
  assert.equal(rules.stormAt("classic", 14), 0);
  assert.equal(rules.windAt("storm", 14), -rules.windAt("storm", 36));
  // In a storm goal it does not stop.
  for (let t = 42; t < 90; t++) assert.equal(rules.stormAt("storm", t, 40), 1);
});
test("the side wind is gentle and changes direction", () => {
  const wind = Array.from({ length: 40 }, (_, t) => rules.windAt("wind", t));
  assert.ok(Math.max(...wind) > 0.05 && Math.max(...wind) <= 0.1);
  assert.ok(Math.min(...wind) < -0.05);
  assert.ok(wind.every((w) => Math.abs(w) < 0.17));
});
test("pads and lava stay clear of the start, palms and each other", () => {
  const palms = Array.from({ length: 1000 }, (_, i) => {
    const z = 1 - (2 * i + 1) / 1000;
    const ring = Math.sqrt(1 - z * z) * 1000;
    return { x: ring * Math.cos(i * 2.4), y: ring * Math.sin(i * 2.4), z: z * 1000 };
  });
  {
    const spots = rules.spotsFor(palms);
    assert.ok(spots.length > 100, String(spots.length));
    assert.deepEqual(spots, rules.spotsFor(palms));
    spots.forEach((spot, i) => {
      assert.ok(gap(spot, { x: 0, y: 0, z: 1000 }) >= 140);
      assert.ok(palms.every((palm) => gap(spot, palm) >= 30));
      assert.ok(spots.every((other, j) => i === j || gap(spot, other) >= 75));
    });
  }
});
test("lava costs time unless shielded", () => {
  const r = new Round();
  assert.equal(r.burn(), true);
  assert.equal(r.time, 58);
  r.pickup("Shield");
  assert.equal(r.burn(), false);
  assert.equal(r.time, 58);
});
test("mud slows but costs no time", () => {
  const r = new Round();
  assert.equal(r.splash(), true);
  assert.equal(r.time, 60);
});
test("a boost pad does not protect against patrols", () => {
  const r = new Round();
  r.surge();
  assert.equal(r.surgeUntil, 1.2);
  assert.equal(r.crash(), false);
});
test("moon landings add their distance score", () => {
  const r = new Round();
  r.tick(10);
  r.land(1500);
  assert.equal(r.score, 1500);
  assert.equal(r.time, 53);
});

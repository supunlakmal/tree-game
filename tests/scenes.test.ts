import { test } from "node:test";
import { strict as assert } from "node:assert";
import { worlds } from "../lib/game/arcade";
import { planTrip, sceneAt, scenes } from "../lib/game/scenes";

test("a run visits every place once, and like never follows like", () => {
  worlds.forEach((_, world) => {
    for (let seed = 0; seed < 300; seed++) {
      const trip = planTrip(world, seed * 7919);
      assert.equal(new Set(trip).size, scenes.length);
      trip.forEach((place, i) => {
        const next = scenes[trip[(i + 1) % trip.length]];
        assert.notEqual(scenes[place].family, next.family);
      });
      assert.equal(sceneAt(trip, 1), trip[0]);
      assert.equal(sceneAt(trip, scenes.length + 1), trip[0]);
      // Worlds with their own driving start at home.
      if (world) assert.equal(trip[0], world);
    }
  });
});
test("the classic world starts anywhere", () => {
  const starts = new Set(
    Array.from({ length: 400 }, (_, seed) => planTrip(0, seed * 104729)[0]),
  );
  assert.equal(starts.size, scenes.length);
});
test("the same seed gives the same trip", () => {
  assert.deepEqual(planTrip(0, 12345.6), planTrip(0, 12345.6));
  assert.notDeepEqual(planTrip(0, 1), planTrip(0, 2));
});
test("each place has a name of its own and a full set of sky colours", () => {
  assert.equal(new Set(scenes.map((s) => s.place)).size, 20);
  for (const { sky, hills, outfit } of scenes) {
    assert.equal(sky.length, 6);
    assert.equal(hills.length, 3);
    assert.ok(outfit.accent >= 0);
  }
});

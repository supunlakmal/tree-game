import { test } from "node:test";
import { strict as assert } from "node:assert";
import { worlds } from "../lib/game/arcade";
import { sceneAt, scenes } from "../lib/game/scenes";

const trip = (world: number) =>
  Array.from({ length: scenes.length + 1 }, (_, i) => sceneAt(world, i + 1));

test("every run starts in the chosen world and visits every place", () => {
  worlds.forEach((_, world) => {
    const seen = trip(world);
    assert.equal(seen[0], world);
    assert.equal(new Set(seen).size, scenes.length);
    seen.slice(1).forEach((place, i) => assert.notEqual(place, seen[i]));
  });
});
test("a first run goes to the city, the moon and the desert", () => {
  assert.deepEqual(
    trip(0).slice(1, 4).map((i) => scenes[i].place),
    ["Neon City", "The Moon", "Arabian Desert"],
  );
});
test("each place has a full set of sky colours", () => {
  for (const { sky, hills } of scenes) {
    assert.equal(sky.length, 6);
    assert.equal(hills.length, 3);
  }
});

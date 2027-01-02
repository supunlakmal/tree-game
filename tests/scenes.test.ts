import { test } from "node:test";
import { strict as assert } from "node:assert";
import { worlds } from "../lib/game/arcade";
import { scenes } from "../lib/game/scenes";
import { MAX_SEED, Trip, type Side } from "../lib/game/trip";

const travel = (world: number, seed: number, steps = 25) => {
  const trip = new Trip(world, seed);
  const seen = [trip.place];
  for (let i = 0; i < steps; i++) {
    trip.enter(((seed >> i % 12) & 1) as Side);
    seen.push(trip.place);
  }
  return seen;
};

test("like never follows like, and both portals lead somewhere new", () => {
  for (let seed = 1; seed < 400; seed++) {
    const trip = new Trip(seed % 6, seed * 7919);
    for (let i = 0; i < 30; i++) {
      const [left, right] = trip.doors;
      assert.notEqual(left.place, right.place);
      assert.notEqual(left.hard, right.hard);
      for (const { place } of trip.doors) {
        assert.ok(place >= 0 && place < scenes.length);
        assert.notEqual(scenes[place].family, scenes[trip.place].family);
      }
      trip.enter((i % 2) as Side);
    }
  }
});
test("no place comes twice within ten worlds", () => {
  for (let seed = 1; seed < 400; seed++) {
    const first = travel(0, seed * 104729, 9);
    assert.equal(new Set(first).size, 10, String(seed));
  }
});
test("the two portals usually drive differently", () => {
  let same = 0;
  for (let seed = 1; seed < 400; seed++) {
    const [left, right] = new Trip(0, seed * 7919).doors;
    if (scenes[left.place].rule === scenes[right.place].rule) same++;
  }
  assert.equal(same, 0);
});
test("the classic world starts anywhere and bought ones at home", () => {
  const starts = new Set(
    Array.from({ length: 400 }, (_, i) => new Trip(0, 1 + i * 104729).place),
  );
  assert.equal(starts.size, scenes.length);
  worlds.forEach((_, world) => {
    if (world) assert.equal(new Trip(world, 77).place, world);
  });
});
test("the same seed gives the same trip", () => {
  for (const seed of [1, 12345, MAX_SEED])
    assert.deepEqual(travel(0, seed), travel(0, seed));
  assert.notDeepEqual(travel(0, 1), travel(0, 2));
});
test("each place has a name of its own and a full set of sky colours", () => {
  assert.equal(new Set(scenes.map((s) => s.place)).size, 20);
  for (const { sky, hills, outfit, rule } of scenes) {
    assert.equal(sky.length, 6);
    assert.equal(hills.length, 3);
    assert.ok(outfit.accent >= 0);
    assert.ok(rule);
  }
});

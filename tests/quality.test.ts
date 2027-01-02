import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { FULL, Quality } from "../lib/game/quality";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
});
/** Runs for some seconds at a speed. */
const run = (quality: Quality, seconds: number, fps: number) => {
  for (let t = 0; t < seconds * fps; t++) quality.add(1 / fps);
};

test("a fast device keeps every effect", () => {
  const quality = new Quality(false, "auto", 1);
  run(quality, 60, 60);
  assert.equal(quality.effects, FULL);
  assert.equal(quality.sharpness.level, 1);
});

test("a slower screen is not mistaken for a slow device", () => {
  const quality = new Quality(false, "auto", 1);
  run(quality, 60, 50);
  assert.equal(quality.effects, FULL);
});

test("a slow device loses effects before sharpness", () => {
  const quality = new Quality(false, "auto", 1);
  run(quality, 1, 60);
  run(quality, 6, 40);
  assert.equal(quality.effects, FULL - 1);
  assert.equal(quality.sharpness.level, 1);
  run(quality, 30, 40);
  assert.equal(quality.effects, 0);
  assert.ok(quality.sharpness.level < 1);
});

test("effects come back after a busy moment, but only once", () => {
  const quality = new Quality(false, "auto", 1);
  run(quality, 2, 60);
  run(quality, 5, 40);
  run(quality, 14, 60);
  assert.equal(quality.effects, FULL);
  run(quality, 5, 40);
  run(quality, 60, 60);
  assert.equal(quality.effects, FULL - 1);
});

test("it is remembered for the day and tried again on the next", () => {
  store.set("wreckwood-effects", "2/10");
  assert.equal(new Quality(false, "auto", 10).effects, 2);
  assert.equal(new Quality(false, "auto", 11).effects, 3);
});

test("the player's choice wins", () => {
  const high = new Quality(false, "high", 1);
  run(high, 30, 25);
  assert.equal(high.effects, FULL);
  assert.equal(high.sharpness.level, 1);
  assert.equal(new Quality(false, "low", 1).effects, 0);
  high.pick("low");
  assert.equal(high.effects, 0);
  high.pick("auto");
  assert.equal(high.effects, FULL);
});

test("phones leave out the extras", () => {
  assert.equal(new Quality(true, "high", 1).effects, 0);
  assert.equal(new Quality(true, "auto", 1).effects, 0);
});

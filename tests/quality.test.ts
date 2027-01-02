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
/** A device whose graphics card is the limit: less to draw is faster. */
const weak = (quality: Quality, seconds: number, full: number) => {
  for (let t = 0; t < seconds; ) {
    const { level } = quality.sharpness;
    const frame = (1 / full) * level ** 2 * (0.6 + 0.1 * quality.effects);
    quality.add(Math.max(1 / 60, frame));
    t += Math.max(1 / 60, frame);
  }
};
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

test("a slow device gets softer first, then loses effects", () => {
  const quality = new Quality(false, "auto", 1);
  run(quality, 1, 60);
  weak(quality, 6, 20);
  assert.equal(quality.effects, FULL);
  assert.equal(quality.sharpness.level, 0.85);
  weak(quality, 60, 20);
  assert.equal(quality.sharpness.level, 0.75);
  assert.ok(quality.effects < FULL);
  const steady = quality.effects;
  weak(quality, 60, 20);
  assert.ok(Math.abs(quality.effects - steady) <= 1);
});

test("a computer busy with something else keeps the nicer picture", () => {
  const quality = new Quality(false, "auto", 1);
  run(quality, 2, 60);
  run(quality, 60, 40);
  assert.equal(quality.effects, FULL);
  assert.equal(quality.sharpness.level, 0.85);
  store.set("palmageddon-sharpness", "0.75");
  const soft = new Quality(false, "auto", 1);
  run(soft, 2, 60);
  run(soft, 40, 40);
  assert.equal(soft.effects, FULL);
});

test("effects come back after a busy moment, but only once", () => {
  store.set("palmageddon-sharpness", "0.75");
  const quality = new Quality(false, "auto", 1);
  run(quality, 2, 60);
  run(quality, 5, 40);
  assert.equal(quality.effects, FULL - 1);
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
  store.set("wreckwood-effects", "4/10");
  store.set("palmageddon-sharpness", "0.75");
  assert.equal(new Quality(false, "auto", 10).sharpness.level, 0.75);
  assert.ok(new Quality(false, "auto", 11).sharpness.level > 0.8);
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

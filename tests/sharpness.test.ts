import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Sharpness } from "../lib/game/sharpness";

function run(sharpness: Sharpness, fps: number, seconds: number) {
  let changes = 0;
  for (let t = 0; t < seconds; t += 1 / fps)
    if (sharpness.add(1 / fps)) changes++;
  return changes;
}

test("one short slow moment changes nothing", () => {
  const sharpness = new Sharpness(1);
  run(sharpness, 60, 3.2);
  assert.equal(run(sharpness, 30, 1.6), 0);
  assert.equal(run(sharpness, 60, 3), 0);
});
test("a slow device steps down and never returns to a slow level", () => {
  const sharpness = new Sharpness(1);
  assert.equal(run(sharpness, 40, 3.2), 1);
  assert.ok(sharpness.level < 0.9);
  const changes = run(sharpness, 60, 120);
  assert.ok(sharpness.level < 1 && changes <= 1, String(changes));
});
test("it stays within its limits", () => {
  const sharpness = new Sharpness(NaN);
  assert.equal(sharpness.level, 1);
  run(sharpness, 10, 60);
  assert.equal(sharpness.level, 0.55);
});
test("a computer that hangs for a while does not blur the rest", () => {
  const sharpness = new Sharpness(1);
  assert.equal(run(sharpness, 2, 12), 0);
  assert.equal(sharpness.level, 1);
});

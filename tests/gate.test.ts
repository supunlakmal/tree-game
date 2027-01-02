import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Gate } from "../lib/game/gate";
import type { Side } from "../lib/game/trip";

/** Drives through with a steering of `turn` radians per second for a while. */
function pass(usual: Side, turn: number, speed = 180, steerFor = 9) {
  const gate = new Gate(0, usual);
  let angle = 0;
  let t = 0;
  while (t < 20) {
    t += 1 / 60;
    if (t < steerFor) angle += turn / 60;
    if (gate.advance(1 / 60, speed, angle)) break;
  }
  return { gate, t, angle };
}

test("there is time to choose, at any speed", () => {
  for (const speed of [180, 340]) {
    const { t } = pass(0, 0, speed);
    assert.ok(t > 3 && t < 4, String(t));
  }
  // A parked or reversing car gets through as well.
  for (const speed of [0, -90]) assert.ok(pass(0, 0, speed).t < 5.5);
});
test("going straight takes the usual portal", () => {
  assert.equal(pass(0, 0).gate.side, 0);
  assert.equal(pass(1, 0).gate.side, 1);
});
test("steering picks the side, whichever is usual", () => {
  for (const usual of [0, 1] as const) {
    assert.equal(pass(usual, 0.4).gate.side, 1);
    assert.equal(pass(usual, -0.4).gate.side, 0);
    // A short tap is enough.
    assert.equal(pass(usual, 1.2, 180, 0.15).gate.side, 1);
  }
});
test("the chosen portal is in the way even of a car that keeps turning", () => {
  for (const turn of [0, 0.3, -1.8, 1.8]) {
    const gate = new Gate(0, 0);
    let angle = 0;
    while (gate.distance > 0) {
      angle += turn / 60;
      gate.advance(1 / 60, 180, angle);
      if (gate.distance > 30) continue;
      const miss = gate.distance * Math.sin(angle - gate.headingOf(gate.side));
      assert.ok(Math.abs(miss) < 6, turn + ": " + miss);
    }
  }
});
test("the choice does not change at the last moment", () => {
  const gate = new Gate(0, 0);
  while (!gate.locked) gate.advance(1 / 60, 180, 0.3);
  while (!gate.advance(1 / 60, 180, -2));
  assert.equal(gate.side, 1);
});

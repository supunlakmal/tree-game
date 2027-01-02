import { test } from "node:test";
import { strict as assert } from "node:assert";
import { PORTAL_AHEAD, PortalPath } from "../lib/game/portal";

/** Seconds until the car is through and the camera, 60 behind, has followed. */
function seconds(speed: number) {
  const path = new PortalPath(0);
  let t = 0;
  while (path.distance > -60 && t < 20) {
    t += 1 / 60;
    path.advance(1 / 60, speed, 0);
  }
  return { t, path };
}

test("at full speed the portal is two seconds away", () => {
  const { t } = seconds(180);
  assert.ok(t > 2 && t < 2.6, String(t));
  assert.ok(seconds(340).t > 2, "nitro still leaves time to look");
});
test("a parked or reversing car still gets through", () => {
  for (const speed of [0, -90]) assert.ok(seconds(speed).t < 5);
});
test("it follows a car that keeps turning", () => {
  const path = new PortalPath(0);
  let angle = 0;
  while (path.distance > 0) {
    angle += (0.01 * 180) / 60;
    path.advance(1 / 60, 180, angle);
    // Sideways miss, well inside the opening when the car arrives.
    const miss = path.distance * Math.sin(angle - path.heading);
    if (path.distance < 60) assert.ok(Math.abs(miss) < 12, String(miss));
  }
  assert.ok(path.distance > -PORTAL_AHEAD);
});

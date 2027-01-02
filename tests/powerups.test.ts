import { test } from "node:test";
import { strict as assert } from "node:assert";
import { powers } from "../lib/game/arcade";
import { createShape, tints } from "../lib/game/powerups";

test("power-ups are alike in size, light to draw and free of broken points", () => {
  for (const kind of powers) {
    let triangles = 0;
    let height = 0;
    for (const [, shape] of createShape(kind)) {
      const { position, normal, color } = shape.attributes;
      for (const { array } of [position, normal, color])
        assert.ok(array.every(Number.isFinite), kind);
      triangles += position.count / 3;
      shape.computeBoundingSphere();
      const { center, radius } = shape.boundingSphere!;
      height = Math.max(height, center.length() + radius);
    }
    assert.ok(triangles < 5000, kind + " " + triangles);
    assert.ok(height > 4.5 && height < 12, kind + " " + height);
  }
});
test("every power has its own colour", () => {
  assert.equal(new Set(Object.values(tints)).size, powers.length);
});

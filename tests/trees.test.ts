import { test } from "node:test";
import { strict as assert } from "node:assert";
import { scenes } from "../lib/game/scenes";
import { createTree } from "../lib/game/trees";

test("every place has its own kind of tree", () => {
  assert.equal(new Set(scenes.map((s) => s.tree)).size, scenes.length);
});
test("trees are alike in size, light to draw and free of broken points", () => {
  for (const { tree } of scenes) {
    const shape = createTree(tree);
    const { position, normal, color } = shape.attributes;
    assert.ok(position.count / 3 <= 1350, tree + " " + position.count / 3);
    for (const { array } of [position, normal, color])
      assert.ok(array.every(Number.isFinite), tree);
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    assert.ok(max.z > 36 && max.z < 54, tree + " height " + max.z);
    assert.ok(min.z < 0, tree + " must reach into the ground");
  }
});

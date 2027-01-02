import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round, type Hud } from "../lib/game/arcade";
import { TipGuide } from "../lib/game/tips";

const hud = (change: Partial<Hud>) =>
  ({ ...new Round().hud(), speed: 0,
    storm: 0,
    arrival: false,
    doors: [],
    ...change }) as Hud;

test("tips follow the run and stay learned", () => {
  const guide = new TipGuide([]);
  assert.match(guide.next(hud({})).text!, /Drive into trees/);
  const chain = guide.next(hud({ hits: 2, elapsed: 3 }));
  assert.match(chain.text!, /chain/);
  assert.deepEqual(chain.learned, ["smash"]);
  assert.match(guide.next(hud({ hits: 3, cops: 1, elapsed: 4 })).text!, /Patrols/);
});
test("a tip goes away after seven seconds even if ignored", () => {
  const guide = new TipGuide([]);
  guide.next(hud({ elapsed: 0 }));
  assert.ok(guide.next(hud({ elapsed: 7 })).text);
  assert.equal(guide.next(hud({ elapsed: 7.1 })).text, null);
});
test("experienced players see nothing", () => {
  const guide = new TipGuide(["smash", "boss", "patrol", "chain", "drift"]);
  assert.equal(guide.next(hud({ hits: 9, cops: 2 })).text, null);
});

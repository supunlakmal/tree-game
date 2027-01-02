import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  buy,
  cars,
  defaultProfile,
  upgradeProfile,
  worlds,
} from "../lib/game/arcade";
import { SEASON } from "../lib/game/config";

const old = (data: object) => upgradeProfile(data as never);

test("a new player owns only the free items", () => {
  assert.deepEqual(old({}).owned, ["Comet GT", "Tropical Sunset"]);
});
test("an old profile keeps its coins and everything it could use", () => {
  const p = old({ coins: 105, car: 1, world: 2, best: 900, daily: "x" });
  assert.equal(p.coins, 105);
  // Scores from before the rules changed do not count any more.
  assert.equal(p.best, 0);
  assert.equal(old({ best: 900, season: SEASON }).best, 900);
  for (const name of [
    "Comet GT",
    "Viper RS",
    "Solar X",
    "Tropical Sunset",
    "Neon City",
    "Arabian Desert",
    "Frozen Wilderness",
  ])
    assert.ok(p.owned.includes(name), name);
  assert.equal(p.owned.length, 7);
});
test("a selected item stays owned even without the coins", () => {
  const p = old({ coins: 0, car: 2, world: 5 });
  assert.ok(p.owned.includes("Solar X") && p.owned.includes("Low-Gravity Moon"));
});
test("upgrading twice changes nothing", () => {
  const once = old({ coins: 60 });
  assert.deepEqual(upgradeProfile(once), once);
  // Coins earned after the upgrade no longer open anything by themselves.
  assert.deepEqual(upgradeProfile({ ...once, coins: 5000 }).owned, once.owned);
});
test("buying takes the exact price once", () => {
  const rich = { ...defaultProfile, coins: cars[1].cost + 7 };
  const next = buy(rich, cars[1])!;
  assert.equal(next.coins, 7);
  assert.ok(next.owned.includes(cars[1].name));
  assert.ok(!rich.owned.includes(cars[1].name));
  assert.equal(buy({ ...next, coins: 9999 }, cars[1]), null);
});
test("buying is refused when one coin short", () => {
  const poor = { ...defaultProfile, coins: worlds[1].cost - 1 };
  assert.equal(buy(poor, worlds[1]), null);
});

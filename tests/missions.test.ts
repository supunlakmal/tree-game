import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round } from "../lib/game/arcade";
import { applyRun, missionsFor, missionState } from "../lib/game/missions";

const empty = missionState({ date: "", progress: [], claimed: [] }, "2027-01-02");
const nothing = {
  hits: 0,
  gold: 0,
  drifts: 0,
  wrecks: 0,
  jumps: 0,
  level: 1,
  longest: 0,
  score: 0,
};
const days = Array.from({ length: 60 }, (_, i) =>
  new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10),
);
const dayWith = (kind: string, tier: number) =>
  days.find((d) => missionsFor(d)[tier].kind === kind)!;

test("a date always gives the same three different missions", () => {
  for (const d of days) {
    assert.deepEqual(missionsFor(d), missionsFor(d));
    assert.equal(new Set(missionsFor(d).map((m) => m.kind)).size, 3);
  }
});
test("missions vary, and every mission turns up within two months", () => {
  const seen = new Set(days.flatMap((d) => missionsFor(d).map((m) => m.label)));
  assert.equal(seen.size, 12);
  const repeats = days.filter(
    (d, i) =>
      i && missionsFor(d).every((m, t) => m.label === missionsFor(days[i - 1])[t].label),
  );
  assert.ok(repeats.length < 6, String(repeats.length));
});
test("totals add up between runs and pay once", () => {
  const date = dayWith("hits", 0);
  const first = applyRun(empty, date, { ...nothing, hits: 20 });
  assert.equal(first.state.progress[0], 20);
  assert.equal(first.coins, 0);
  const second = applyRun(first.state, date, { ...nothing, hits: 20 });
  assert.equal(second.state.progress[0], 30);
  assert.equal(second.coins, 20);
  assert.equal(applyRun(second.state, date, { ...nothing, hits: 99 }).coins, 0);
});
test("reach goals keep the best run instead of adding up", () => {
  const date = dayWith("longest", 1);
  const one = applyRun(empty, date, { ...nothing, longest: 9 });
  const two = applyRun(one.state, date, { ...nothing, longest: 8 });
  assert.equal(two.state.progress[1], 9);
});
test("a new day starts fresh", () => {
  const date = dayWith("hits", 0);
  const done = applyRun(empty, date, { ...nothing, hits: 30 }).state;
  assert.deepEqual(missionState(done, "2030-05-05").claimed, [false, false, false]);
  assert.equal(missionState(done, date), done);
});
test("the round counts what missions need", () => {
  const r = new Round();
  r.smash(3, 1, true);
  r.smash(1, 0, false);
  r.pickup("Shield");
  r.crash();
  r.land();
  const { hits, gold, drifts, wrecks, jumps } = r.hud();
  assert.deepEqual([hits, gold, drifts, wrecks, jumps], [4, 1, 3, 1, 1]);
});

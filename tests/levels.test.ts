import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Round, nextTarget } from "../lib/game/arcade";
import { STAGES, planWorld, type GoalKind, type Level } from "../lib/game/levels";
import { ruleHints, type Rule } from "../lib/game/worldRules";

const rules = Object.keys(ruleHints) as Rule[];

/** A round whose current goal is of one kind. */
function facing(kind: GoalKind, target: number) {
  const r = new Round();
  const level: Level = {
    ...r.rules,
    goal: { kind, target, label: "" },
    secondsPerPalm: 0.5,
  };
  r.levels = [level, r.levels[1], r.levels[2]];
  r.rules = level;
  return r;
}
const clear = (r: Round) => {
  for (let i = 0; i < 400 && r.level === 1; i++) r.smash(1, 0, false);
};
const finish = (r: Round) => {
  for (let i = 0; i < 400 && !r.resting; i++) r.smash(1, 0, true);
};

test("clearing a goal pays score and coins and starts the next", () => {
  const r = facing("palms", 8);
  r.smash(7, 0, false);
  const { score, coins } = r;
  assert.equal(r.level, 1);
  r.smash(1, 0, false);
  assert.equal(r.level, 2);
  assert.equal(r.coins - coins, 1 + 6);
  assert.ok(r.score - score >= 300 + 1000);
  assert.equal(r.progress, 0);
});
test("one event clears at most one level and drops the surplus", () => {
  const r = facing("palms", 8);
  r.smash(60, 0, false);
  assert.equal(r.level, 2);
  assert.equal(r.progress, 0);
});
test("a broken chain resets a chain goal", () => {
  const r = facing("chain", 9);
  r.smash(5, 0, false);
  assert.equal(r.progress, 5);
  r.tick(4.1);
  assert.equal(r.progress, 0);
});
test("each goal only moves on its own event", () => {
  const wreck = (r: Round) => {
    r.pickup("Shield");
    r.crash();
  };
  const moves: [GoalKind, (r: Round) => unknown][] = [
    ["drift", (r) => r.smash(1, 0, true)],
    ["gold", (r) => r.smash(1, 1, false)],
    ["wreck", wreck],
    ["pads", (r) => r.surge()],
    ["jump", (r) => r.land(0, false)],
  ];
  for (const [kind] of moves)
    for (const [other, event] of moves) {
      const r = facing(kind, 9);
      event(r);
      assert.equal(r.progress, kind === other ? 1 : 0, kind + "/" + other);
    }
});
test("lava and mud take progress away", () => {
  for (const slip of ["burn", "splash"] as const) {
    const r = facing("dodge", 30);
    r.smash(5, 0, false);
    r[slip]();
    assert.equal(r.progress, 2);
    r[slip]();
    assert.equal(r.progress, 0);
  }
});
test("the clock holds a minute and the rest turns into points", () => {
  const r = facing("palms", 99);
  r.smash(4, 0, false);
  assert.equal(r.time, 60);
  assert.equal(r.score, 100 + 100 + 200 + 200 + 200);
  r.tick(10);
  r.smash(2, 0, false);
  assert.equal(r.time, 51);
});
test("after three goals the clock rests until the next world", () => {
  const r = new Round(5);
  for (let i = 0; i < 400 && !r.resting; i++) {
    r.tick(0.1);
    r.smash(1, 0, true);
  }
  assert.equal(r.level, STAGES);
  const { time, score } = r;
  r.tick(1);
  assert.equal(r.time, time);
  assert.equal(r.visits.length, 1);
  // Trees still count, but nothing is cleared twice.
  r.smash(1, 0, false);
  assert.ok(r.score > score);
  assert.equal(r.visits.length, 1);
  r.begin({ place: 3, rule: "ice", hard: false });
  assert.equal(r.level, STAGES + 1);
  assert.equal(r.world, 2);
  assert.equal(r.resting, false);
  r.tick(1);
  assert.equal(r.time, time, "a moment to look around");
  r.tick(1);
  r.tick(1);
  assert.ok(r.time < time);
});
test("stars for speed, a chain and no crash, and always at least one", () => {
  const perfect = new Round();
  finish(perfect);
  assert.deepEqual(perfect.visits, [
    { place: 0, stars: 3, fast: true, chain: true, clean: true },
  ]);
  const poor = new Round();
  poor.crash();
  poor.tick(50);
  poor.time = 60;
  poor.tick(50);
  for (let i = 0; i < 900 && !poor.resting; i++) {
    poor.time = 60;
    poor.tick(i % 11 ? 0.3 : 5);
    poor.smash(1, 0, true);
    if (poor.rules.goal.kind === "chain") poor.smash(40, 0, true);
  }
  assert.equal(poor.visits[0].clean, false);
  assert.equal(poor.visits[0].fast, false);
  assert.ok(poor.visits[0].stars >= 1);
});
test("a hard world pays more", () => {
  const pay = (hard: boolean) => {
    const r = new Round();
    finish(r);
    r.begin({ place: 1, rule: "pads", hard });
    const { score, coins } = r;
    r.smash(2, 0, false);
    return [r.score - score, r.coins - coins];
  };
  assert.deepEqual(pay(true), [pay(false)[0] * 1.5, pay(false)[1] * 2]);
});
test("goals stay within reach and never repeat in a row", () => {
  for (let seed = 1; seed < 200; seed += 7)
    for (const hard of [false, true]) {
      let before: GoalKind | undefined;
      for (let world = 1; world <= 30; world++) {
        const rule = rules[(seed + world) % rules.length];
        const plan = planWorld(world, { seed, rule, hard, before });
        assert.equal(plan.length, STAGES);
        for (const { goal, patrols, patrolSpeed, secondsPerPalm } of plan) {
          assert.notEqual(goal.kind, before, seed + "/" + world);
          before = goal.kind;
          assert.ok(Number.isInteger(goal.target) && goal.target >= 1);
          assert.ok(goal.target <= 55, goal.label);
          assert.ok(patrols >= 0 && patrols <= 4);
          assert.ok(patrolSpeed <= 150 && secondsPerPalm >= 0.12);
          if (goal.kind === "wreck") assert.ok(patrols > 0);
          assert.ok(!goal.label.includes("palm"));
        }
        assert.equal(plan[2].goal.kind === "boss", world % 2 === 0);
      }
    }
});
test("the last ten seconds tick once each", () => {
  const r = new Round();
  for (let i = 0; i < 60 * 61; i++) r.tick(1 / 60);
  assert.equal(r.time, 0);
  assert.equal(r.cues.filter((c) => c.kind === "tick").length, 10);
});
test("the result points at the closest target", () => {
  const r = facing("palms", 8);
  r.smash(7, 0, false);
  assert.equal(nextTarget(r.hud(), 1, []), "1 tree from Level 2");
  assert.equal(nextTarget(r.hud(), 199, []), "1 coin to Neon City");
  clear(r);
});

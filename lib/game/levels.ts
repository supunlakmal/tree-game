import type { Rule } from "./worldRules";

export type GoalKind =
  | "palms"
  | "chain"
  | "drift"
  | "wreck"
  | "gold"
  | "boss"
  | "pads"
  | "storm"
  | "jump"
  | "dodge";
export type BossKind = "charger" | "bomber" | "twins";

export interface Level {
  goal: { kind: GoalKind; target: number; label: string; boss?: BossKind };
  secondsPerPalm: number;
  /** Time awarded for clearing the level. */
  bonusSeconds: number;
  patrols: number;
  /** Ground speed of the first patrol; each later one adds PATROL_SPEED_STEP. */
  patrolSpeed: number;
  /** A quick driver clears it within this many seconds. */
  par: number;
}

/** Two goals and a finish, then the portals. */
export const STAGES = 3;
export const worldOf = (level: number) => Math.ceil(level / STAGES);
export const stageOf = (level: number) => ((level - 1) % STAGES) + 1;

export const PATROL_SPEED_STEP = 9;
export const BOSS = {
  /** Speed while charging, and while keeping ahead of the player. */
  speed: 120,
  leadSpeed: 270,
  /** Seconds it cannot be hit again. */
  safe: 2.5,
  hitSeconds: 4,
  coins: 25,
  score: 5000,
};
const bosses: BossKind[] = ["charger", "bomber", "twins"];

/** The finish of a world without a boss uses what is special about it. */
const finals: Record<Rule, GoalKind> = {
  classic: "chain",
  pads: "pads",
  ice: "drift",
  storm: "storm",
  wind: "storm",
  lava: "dodge",
  mud: "dodge",
  jumps: "jump",
  bounce: "jump",
  gold: "gold",
};

// First target, step per world, cap, and seconds a quick driver needs for one.
const targets: Record<GoalKind, [number, number, number, number]> = {
  palms: [22, 3, 44, 1],
  chain: [14, 2, 30, 1.1],
  drift: [8, 1, 16, 2.1],
  wreck: [2, 0.25, 4, 8],
  gold: [4, 0.4, 7, 4.5],
  boss: [3, 0.34, 6, 5.5],
  pads: [4, 0.4, 7, 4],
  storm: [22, 3, 44, 1],
  jump: [3, 0.25, 4, 7],
  dodge: [20, 3, 40, 1.1],
};

export const plural = (n: number, word: string) =>
  n.toLocaleString("en") + " " + word + (n === 1 ? "" : "s");

function label(kind: GoalKind, n: number, rule: Rule, boss?: BossKind) {
  switch (kind) {
    case "palms":
      return "Smash " + plural(n, "tree");
    case "chain":
      return "Chain " + plural(n, "tree");
    case "drift":
      return rule === "ice"
        ? "Slide into " + plural(n, "tree")
        : "Drift into " + plural(n, "tree");
    case "gold":
      return "Smash " + plural(n, "gold tree");
    case "wreck":
      return "Wreck " + plural(n, "patrol") + " with a power-up";
    case "pads":
      return "Hit " + plural(n, "boost pad");
    case "storm":
      return (
        "Smash " +
        plural(n, "tree") +
        (rule === "wind" ? " in the strong wind" : " in the storm")
      );
    case "jump":
      return (
        "Land " + plural(n, "jump") + (rule === "jumps" ? " from ramps" : "")
      );
    case "dodge":
      return (
        "Smash " +
        plural(n, "tree") +
        (rule === "lava" ? ". Lava takes 3 away" : ". Mud takes 3 away")
      );
    case "boss":
      return {
        charger: "Ram the boss with a power-up",
        bomber: "Dodge the mines, ram the bomber",
        twins: "Ram both twins with a power-up",
      }[boss ?? "charger"];
  }
}

/** What is still missing, worded to fit "… from Level 5". */
export function remaining(kind: GoalKind, n: number) {
  const words: Record<GoalKind, string> = {
    palms: "tree",
    chain: "chained tree",
    drift: "drift tree",
    wreck: "patrol",
    gold: "gold tree",
    boss: "boss hit",
    pads: "boost pad",
    storm: "tree",
    jump: "jump",
    dodge: "tree",
  };
  return plural(n, words[kind]);
}

export interface WorldSetup {
  seed: number;
  rule: Rule;
  /** One more patrol and bigger goals, for more points and coins. */
  hard: boolean;
  /** The goal just before this world, which should not come again. */
  before?: GoalKind;
}

/** The levels of the nth world of a run. The same setup gives the same goals. */
export function planWorld(
  world: number,
  { seed, rule, hard, before }: WorldSetup,
): Level[] {
  let state = ((seed + world * 7919) % 2147483646) + 1;
  const pick = (n: number) => {
    state = (state * 48271) % 2147483647;
    return state % n;
  };
  pick(2);
  const final = world % 2 ? finals[rule] : "boss";
  const kinds: GoalKind[] = ["palms", final === "chain" ? "drift" : "chain"];
  if (world > 1) {
    const pool: GoalKind[] = ["palms", "chain", "drift", "gold", "wreck"];
    let open = pool.filter((kind) => kind !== final && kind !== before);
    kinds[0] = open[pick(open.length)];
    open = pool.filter((kind) => kind !== final && kind !== kinds[0]);
    kinds[1] = open[pick(open.length)];
  }
  return [...kinds, final].map((kind, stage) => {
    const [first, step, cap, pace] = targets[kind];
    // Each world starts a little below where the last one ended.
    const climb = world - 1 + (stage - 1) * 0.5;
    let target = Math.min(cap, first + step * Math.max(0, climb));
    if (world === 1) target *= 0.85;
    if (hard) target *= 1.25;
    target = Math.round(target);
    if (kind === "jump" || kind === "gold") target = Math.max(2, target);
    const boss =
      kind === "boss" ? bosses[(world / 2 - 1) % bosses.length] : undefined;
    // Each twin takes half of the hits.
    if (boss === "twins") target = Math.max(4, 2 * Math.round(target / 2));
    const base = kind === "boss" ? 0 : world === 1 ? stage && 1 : world < 4 ? 2 : 3;
    const patrols = Math.min(4, hard && kind !== "boss" ? base + 1 : base);
    return {
      goal: { kind, target, label: label(kind, target, rule, boss), boss },
      // Rewards keep shrinking, so even an expert's run comes to an end.
      secondsPerPalm:
        Math.round(Math.max(0.12, 0.55 - 0.05 * (world - 1)) * 100) / 100,
      bonusSeconds: Math.max(4, 9 - world),
      patrols,
      patrolSpeed: Math.min(150, 83 + 9 * (world - 1) + (hard ? 8 : 0)),
      par: Math.round(target * pace + 4),
    };
  });
}

export type GoalKind = "palms" | "chain" | "drift" | "wreck" | "gold" | "boss";
export interface Level {
  goal: { kind: GoalKind; target: number; label: string };
  secondsPerPalm: number;
  /** Time awarded for clearing the level. */
  bonusSeconds: number;
  patrols: number;
  /** Ground speed of the first patrol; each later one adds PATROL_SPEED_STEP. */
  patrolSpeed: number;
}

export const PATROL_SPEED_STEP = 9;
export const BOSS = {
  every: 5,
  /** Speed while charging, and while keeping ahead of the player. */
  speed: 120,
  leadSpeed: 270,
  /** Seconds it cannot be hit again. */
  safe: 2.5,
  hitSeconds: 4,
  coins: 25,
  score: 5000,
};

// Kind, target, seconds per palm, patrols.
const opening: [GoalKind, number, number, number][] = [
  ["palms", 8, 1, 0],
  ["palms", 12, 1, 1],
  ["chain", 6, 1, 1],
  ["drift", 5, 0.8, 1],
  ["boss", 3, 0.8, 0],
  ["gold", 2, 0.8, 2],
  ["chain", 10, 0.6, 2],
];
// After the opening levels the goals repeat: first target, step per lap, cap.
const cycle: [GoalKind, number, number, number][] = [
  ["palms", 18, 4, 40],
  ["drift", 8, 2, 20],
  ["wreck", 2, 1, 4],
  ["gold", 3, 1, 6],
  ["chain", 12, 3, 25],
];

export const plural = (n: number, word: string) => n + " " + word + (n === 1 ? "" : "s");

function label(kind: GoalKind, n: number) {
  if (kind === "palms") return "Smash " + plural(n, "palm");
  if (kind === "chain") return "Chain " + plural(n, "palm");
  if (kind === "drift") return "Drift into " + plural(n, "palm");
  if (kind === "gold") return "Smash " + plural(n, "gold palm");
  if (kind === "boss") return "Ram the boss with a power-up";
  return "Wreck " + plural(n, "patrol") + " with a power-up";
}

/** What is still missing, worded to fit "… from Level 5". */
export function remaining(kind: GoalKind, n: number) {
  if (kind === "chain") return plural(n, "chained palm");
  if (kind === "drift") return plural(n, "drift palm");
  if (kind === "gold") return plural(n, "gold palm");
  if (kind === "boss") return plural(n, "boss hit");
  return plural(n, kind === "wreck" ? "patrol" : "palm");
}

export function levelAt(n: number): Level {
  let [kind, target, secondsPerPalm, patrols] = opening[n - 1] ?? opening[6];
  if (n > opening.length) {
    // Boss levels sit on top of the goal cycle and do not use up a turn.
    const bosses = Math.floor(n / BOSS.every) - 1;
    const i = n - opening.length - 1 - bosses;
    const [next, first, step, cap] = cycle[i % cycle.length];
    kind = next;
    target = Math.min(cap, first + step * Math.floor(i / cycle.length));
    // Time rewards keep shrinking, so even an expert's run comes to an end.
    secondsPerPalm = Math.max(
      0.15,
      n <= 12 ? 0.6 - 0.05 * (n - opening.length) : 0.35 - 0.02 * (n - 12),
    );
    patrols = 3;
    if (n % BOSS.every === 0) {
      kind = "boss";
      target = Math.min(6, 2 + n / BOSS.every);
      patrols = 0;
    }
  }
  return {
    goal: { kind, target, label: label(kind, target) },
    secondsPerPalm: Math.round(secondsPerPalm * 100) / 100,
    bonusSeconds: Math.max(2, 10 - Math.floor(Math.max(0, n - 6) / 2)),
    patrols,
    patrolSpeed: Math.min(150, 83 + 4 * (n - 1)),
  };
}

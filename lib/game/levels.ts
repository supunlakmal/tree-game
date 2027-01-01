export type GoalKind = "palms" | "chain" | "drift" | "wreck" | "gold";
export interface Level {
  goal: { kind: GoalKind; target: number; label: string };
  secondsPerPalm: number;
  patrols: number;
  /** Ground speed of the first patrol; each later one adds PATROL_SPEED_STEP. */
  patrolSpeed: number;
}

export const LEVEL_BONUS_SECONDS = 10;
export const PATROL_SPEED_STEP = 9;

// Kind, target, seconds per palm, patrols.
const opening: [GoalKind, number, number, number][] = [
  ["palms", 8, 1, 0],
  ["palms", 12, 1, 1],
  ["chain", 6, 1, 1],
  ["drift", 5, 0.8, 1],
  ["wreck", 1, 0.8, 2],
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
  return "Wreck " + plural(n, "patrol") + " with a power-up";
}

/** What is still missing, worded to fit "… from Level 5". */
export function remaining(kind: GoalKind, n: number) {
  if (kind === "chain") return plural(n, "chained palm");
  if (kind === "drift") return plural(n, "drift palm");
  if (kind === "gold") return plural(n, "gold palm");
  return plural(n, kind === "wreck" ? "patrol" : "palm");
}

export function levelAt(n: number): Level {
  let [kind, target, secondsPerPalm, patrols] = opening[n - 1] ?? opening[6];
  if (n > opening.length) {
    const i = n - opening.length - 1;
    const [next, first, step, cap] = cycle[i % cycle.length];
    kind = next;
    target = Math.min(cap, first + step * Math.floor(i / cycle.length));
    secondsPerPalm = Math.max(0.35, 0.6 - 0.05 * (i + 1));
    patrols = 3;
  }
  return {
    goal: { kind, target, label: label(kind, target) },
    secondsPerPalm,
    patrols,
    patrolSpeed: Math.min(150, 83 + 4 * (n - 1)),
  };
}

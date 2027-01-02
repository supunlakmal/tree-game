import { PLANET_RADIUS } from "./config";

/** What makes a place drive differently. Every scene has one. */
export type Rule =
  | "classic"
  | "pads"
  | "ice"
  | "storm"
  | "lava"
  | "jumps"
  | "wind"
  | "mud"
  | "bounce"
  | "gold";

/** One short line for the player on arrival. */
export const ruleHints: Record<Rule, string> = {
  classic: "Classic driving",
  pads: "Hit the boost pads",
  ice: "Ice. Turn early",
  storm: "Sandstorms push you aside",
  lava: "Lava costs 2 seconds",
  jumps: "Low gravity. Take the ramps",
  wind: "Side wind. Steer against it",
  mud: "Mud slows you down",
  bounce: "Bounce pads throw you high",
  gold: "Twice as many gold trees",
};

/** One line per world for the garage. */
export const worldHints = [
  "Random start",
  "Hit boost pads",
  "Survive sandstorms",
  "Slide on ice",
  "Dodge lava pools",
  "Huge jumps score",
];

export const SPOT_RADIUS = 16;
const SPOT_COUNT = 180;
export const SURGE_SECONDS = 1.2;
export const BURN_SECONDS = 2;
export const MINE_SECONDS = 3;

// Seconds since arriving: a warning, then the storm, then calm, over and over.
export const STORM = { every: 22, warn: 8, start: 10, end: 18 };

/**
 * 0 is clear and 1 is the full storm. It fades in and out over a second. In a
 * storm goal it starts at `since` and does not stop.
 */
export function stormAt(rule: Rule, time: number, since?: number) {
  if (rule !== "storm") return 0;
  if (since !== undefined) return Math.max(0, Math.min(1, time - since));
  const t = time % STORM.every;
  return Math.max(0, Math.min(1, t - STORM.start, STORM.end - t));
}

/** Sideways push in radians. Storms alternate sides and the wind swings. */
export function windAt(rule: Rule, time: number, since?: number) {
  if (rule === "wind") {
    const strong = since === undefined ? 0 : Math.min(1, time - since);
    return (0.1 + 0.06 * strong) * Math.sin(time * 0.45);
  }
  const side = Math.floor(time / STORM.every) % 2 ? -1 : 1;
  return 0.17 * side * stormAt(rule, time, since);
}

type Point = { x: number; y: number; z: number };

/** Fixed places for pads, lava or mud, clear of trees and of the start. */
export function spotsFor(avoid: Point[]): Point[] {
  let seed = 7919;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const near = (a: Point, b: Point, gap: number) =>
    (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < gap * gap;
  const start = { x: 0, y: 0, z: PLANET_RADIUS };
  const spots: Point[] = [];
  for (let i = 0; i < 4000 && spots.length < SPOT_COUNT; i++) {
    const z = 2 * random() - 1;
    const turn = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - z * z);
    const spot = {
      x: ring * Math.cos(turn) * PLANET_RADIUS,
      y: ring * Math.sin(turn) * PLANET_RADIUS,
      z: z * PLANET_RADIUS,
    };
    if (
      near(spot, start, 140) ||
      spots.some((other) => near(spot, other, 75)) ||
      avoid.some((tree) => near(spot, tree, SPOT_RADIUS + 14))
    )
      continue;
    spots.push(spot);
  }
  return spots;
}

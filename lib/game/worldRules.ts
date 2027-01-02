import { PLANET_RADIUS } from "./config";

// Indexes into worlds in arcade.ts.
export const NEON = 1;
export const DESERT = 2;
export const ICE = 3;
export const LAVA = 4;
export const MOON = 5;

/** One line per world for the garage. */
export const worldHints = [
  "Classic driving, random start",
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

// A warning, then the storm, then calm. Every 30 seconds.
export const STORM = { every: 30, warn: 19, start: 21, end: 29 };

/** 0 is clear and 1 is the full storm. It fades in and out over a second. */
export function stormAt(world: number, elapsed: number) {
  if (world !== DESERT) return 0;
  const t = elapsed % STORM.every;
  return Math.max(0, Math.min(1, t - STORM.start, STORM.end - t));
}

/** Sideways push in radians. It alternates sides from storm to storm. */
export function windAt(world: number, elapsed: number) {
  const side = Math.floor(elapsed / STORM.every) % 2 ? -1 : 1;
  return 0.17 * side * stormAt(world, elapsed);
}

type Point = { x: number; y: number; z: number };

/** Fixed places for boost pads or lava, clear of palms and of the start. */
export function spotsFor(world: number, avoid: Point[]): Point[] {
  if (world !== NEON && world !== LAVA) return [];
  let seed = 7919 + world;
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
      avoid.some((palm) => near(spot, palm, SPOT_RADIUS + 14))
    )
      continue;
    spots.push(spot);
  }
  return spots;
}

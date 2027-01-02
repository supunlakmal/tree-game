import { scenes } from "./scenes";

/** One of the two ways out of a world. */
export interface Door {
  place: number;
  hard: boolean;
}
export type Side = 0 | 1;

export const MAX_SEED = 2147483646;

/**
 * The places of one run. A seed decides which two places wait behind each pair
 * of portals, and the player picks one. The classic world starts anywhere.
 */
export class Trip {
  /** Counts from 1. */
  world = 1;
  place: number;
  hard = false;
  /** Left and right. */
  doors!: [Door, Door];
  private visited: number[];
  private state: number;

  constructor(start: number, seed: number) {
    this.state = seed;
    this.place = start || this.pick(scenes.length);
    this.visited = [this.place];
    this.deal();
  }

  private pick(n: number) {
    this.state = (this.state * 48271) % 2147483647;
    return this.state % n;
  }

  /** A new place that looks and drives unlike the given ones, if possible. */
  private choose(unlike: number[]) {
    const open = scenes
      .map((_, i) => i)
      .filter((i) => !this.visited.includes(i) && !unlike.includes(i));
    const looks = (i: number) =>
      unlike.every((j) => scenes[i].family !== scenes[j].family);
    const drives = (i: number) =>
      unlike.every((j) => scenes[i].rule !== scenes[j].rule);
    const fits = [
      open.filter((i) => looks(i) && drives(i)),
      // Like never follows like, even when little is left to choose from.
      open.filter((i) => scenes[i].family !== scenes[unlike[0]].family),
    ].find((list) => list.length);
    return fits?.[this.pick(fits.length)];
  }

  private deal() {
    let left = this.choose([this.place]);
    let right =
      left === undefined ? undefined : this.choose([this.place, left]);
    if (left === undefined || right === undefined) {
      // Everything was seen, so the places come round again.
      this.visited = this.visited.slice(-4);
      left = this.choose([this.place])!;
      right = this.choose([this.place, left])!;
    }
    const hard = this.pick(2);
    this.doors = [
      { place: left, hard: hard === 0 },
      { place: right, hard: hard === 1 },
    ];
  }

  enter(side: Side) {
    const { place, hard } = this.doors[side];
    this.place = place;
    this.hard = hard;
    this.world++;
    this.visited.push(place);
    this.deal();
  }
}

const LAST = "palmageddon-start";

/** A seed for a new run that does not start where the last one did. */
export function newSeed(world: number) {
  const roll = () => 1 + Math.floor(Math.random() * MAX_SEED);
  let seed = roll();
  try {
    const last = Number(localStorage.getItem(LAST) ?? -1);
    while (!world && new Trip(world, seed).place === last) seed = roll();
    localStorage.setItem(LAST, String(new Trip(world, seed).place));
  } catch {
    // Without storage the same place may come twice.
  }
  return seed;
}

import type { Side } from "./trip";

/** How far ahead the two portals open. */
export const GATE_AHEAD = 390;
/** They close in at least this fast, so a parked car still gets through. */
const MIN_SPEED = 90;
/** And no faster than this, so there is time to choose. */
const MAX_SPEED = 130;
/** From here on the choice is made. */
const LOCK = 110;
/** The camera follows the car by about this much. */
const BEHIND = 55;
/** Steering off by this many radians picks a side. */
const LEAN = 0.05;
/** The pair stays in front of a car that turns further than this. */
const SWING = 0.2;
/** Half the gap between the two. */
const APART = 50;

/**
 * Two portals in the car's path, left and right. The player steers towards one
 * and nobody can miss. It is part of the run, so the server sees the same
 * choice.
 */
export class Gate {
  /** Left to go for the car. Negative once it is through. */
  distance = GATE_AHEAD;
  side: Side;
  locked = false;
  private lean = 0;

  constructor(
    public heading: number,
    /** Where a car ends up that keeps going straight. */
    private readonly usual: Side,
  ) {
    this.side = usual;
  }

  /** True once the camera is through as well. */
  advance(dt: number, speed: number, angle: number) {
    this.distance -= Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)) * dt;
    this.lean = angle - this.heading;
    const extra = this.lean - Math.min(SWING, Math.max(-SWING, this.lean));
    this.heading += extra * (1 - Math.exp(-6 * dt));
    if (!this.locked) {
      this.side =
        this.lean > LEAN ? 1 : this.lean < -LEAN ? 0 : this.usual;
      this.locked = this.distance < LOCK;
    }
    return this.distance <= -BEHIND;
  }

  /** Direction of a portal. The chosen one slides into the car's way. */
  headingOf(side: Side) {
    const spread = Math.atan(APART / Math.max(60, this.distance));
    const own = this.heading + (side ? spread : -spread);
    const near = Math.min(1, Math.max(0, (LOCK - this.distance) / 70));
    const pull = near * near * (3 - 2 * near);
    if (side === this.side)
      return own + (this.heading + this.lean - own) * pull;
    return own + (side ? 0.5 : -0.5) * pull;
  }
}

const PERIOD = 1.5;
/** Below this many frames per second the picture is too heavy. */
const SLOW = 44;
const STEADY = 57;
const LOWEST = 0.55;
/** Seconds. No picture of ours takes this long. */
const STALL = 0.25;

/**
 * Finds a sharpness the device can keep up with. Every change rebuilds the
 * screen buffers, which freezes the game for a moment, so changes are rare.
 */
export class Sharpness {
  private time = 0;
  private frames = 0;
  private slow = 0;
  private steady = 0;
  /** Never goes back above this, as it was too slow before. */
  private limit = 1;

  constructor(
    public level: number,
    /** How sharp it may get again by itself. */
    private readonly most = 1,
  ) {
    this.level = Math.min(1, Math.max(LOWEST, level || 1));
  }

  /** Forget the current period, for moments that say nothing about speed. */
  reset() {
    this.time = this.frames = 0;
  }

  /** Counts one frame. True when the level has changed. */
  add(frame: number) {
    // The whole computer was busy. A softer picture would not have helped.
    if (frame > STALL) {
      this.reset();
      return false;
    }
    this.time += frame;
    this.frames++;
    if (this.time < PERIOD) return false;
    const fps = this.frames / this.time;
    this.reset();
    this.slow = fps < SLOW ? this.slow + 1 : 0;
    this.steady = fps > STEADY ? this.steady + 1 : 0;
    const before = this.level;
    if (this.slow >= 2) {
      // One big step beats several small ones.
      this.limit = Math.max(LOWEST, before - 0.06);
      this.level = Math.max(LOWEST, before - (fps < 30 ? 0.24 : 0.12));
      this.slow = 0;
    } else if (this.steady >= 7) {
      this.level = Math.max(before, Math.min(this.limit, this.most, before + 0.1));
      this.steady = 0;
    }
    return this.level !== before;
  }
}

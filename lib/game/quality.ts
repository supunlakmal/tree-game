import { Sharpness } from "./sharpness";

/** What the player picked. "auto" finds what the device can keep up with. */
export const graphics = ["auto", "high", "low"] as const;
export type Graphics = (typeof graphics)[number];

const CHOICE = "wreckwood-graphics";
const EFFECTS = "wreckwood-effects";
/** Older name, from before the game was renamed. Kept, as players have it. */
const SHARPNESS = "palmageddon-sharpness";

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

export function loadGraphics(): Graphics {
  return graphics.find((choice) => choice === read(CHOICE)) ?? "auto";
}
export const saveGraphics = (choice: Graphics) => write(CHOICE, choice);

/** Extra effects, and what each step down leaves out. */
export const FULL = 4;
export const MIRROR = 4;
export const SHADE = 3;
export const MOTION = 2;

const PERIOD = 1.5;
/** Seconds. The whole computer was busy; see sharpness.ts. */
const STALL = 0.25;
/** About a minute. */
const REST = 40;
/** Frames that show how fast the screen itself is. */
const RUN = 8;

/** Sharpness to try before any effect has to go. The eye hardly sees it. */
const SOFTER = [0.85, 0.75];

/**
 * Keeps the game smooth. Slow devices first draw a little less sharp, then
 * lose extra effects one by one, and only then get really soft.
 */
export class Quality {
  readonly sharpness: Sharpness;
  /** 0 to FULL. */
  effects: number;
  private time = 0;
  private frames = 0;
  private slow = 0;
  private steady = 0;
  /** Periods to leave everything as it is. */
  private rest = 0;
  /** What it was like before the last steps down, to see if they helped. */
  private before?: { average: number; effects: number; steps: number };
  private recent: number[] = [];
  /** How often each level was too slow in this run. */
  private readonly failed = [0, 0, 0, 0, 0];
  /** The shortest time between pictures this screen can do. */
  private best = Infinity;

  constructor(
    private readonly phone: boolean,
    private choice: Graphics = loadGraphics(),
    today = Math.floor(Date.now() / 86400000),
  ) {
    this.sharpness = new Sharpness(
      choice === "high"
        ? 1
        : Number(read(SHARPNESS)) || (phone ? 0.85 : 1),
      // On computers the effects come back first.
      phone ? 1 : SOFTER[1],
    );
    const [level, day] = (read(EFFECTS) ?? "").split("/").map(Number);
    const known = Number.isInteger(level) && Number.isInteger(day);
    this.effects = known ? Math.min(FULL, Math.max(0, level)) : FULL;
    // Another day, another try: something else may have slowed the computer.
    if (known && day !== today && !phone) {
      if (this.effects < FULL) this.effects++;
      else this.sharpness.level = Math.min(1, this.sharpness.level + 0.1);
    }
    this.day = today;
    this.pick(choice);
  }
  private readonly day: number;

  /** The player changed the setting. */
  pick(choice: Graphics) {
    if (choice === "high") this.effects = FULL;
    if (choice === "low") this.effects = 0;
    if (choice === "auto" && this.choice === "low") this.effects = FULL;
    if (this.phone) this.effects = 0;
    this.choice = choice;
    this.reset();
  }

  /** Forget the current period, for moments that say nothing about speed. */
  reset() {
    this.time = this.frames = this.slow = 0;
    this.recent = [];
    this.sharpness.reset();
  }

  /** Counts one frame. Tells what has changed. */
  add(frame: number): "effects" | "sharpness" | undefined {
    if (this.choice === "high") return;
    if (!this.effects) {
      if (!this.sharpness.add(frame)) {
        if (this.phone || this.sharpness.level < 0.75 || frame > STALL) return;
        this.time += frame;
        this.frames++;
        if (this.time < PERIOD) return;
        const fine = this.time / this.frames < 1 / 57;
        this.time = this.frames = 0;
        if (!fine) this.steady = 0;
        return fine ? this.recover() : undefined;
      }
      write(SHARPNESS, this.sharpness.level.toFixed(2));
      return "sharpness";
    }
    if (frame > STALL) {
      this.time = this.frames = 0;
      return;
    }
    this.time += frame;
    this.frames++;
    this.recent.push(frame);
    if (this.recent.length > RUN) this.recent.shift();
    if (this.recent.length === RUN)
      this.best = Math.min(
        this.best,
        Math.max(1 / 60, this.recent.reduce((a, b) => a + b) / RUN),
      );
    if (this.time < PERIOD) return;
    const average = this.time / this.frames;
    this.time = this.frames = 0;
    if (this.rest-- > 0) return;
    const late = average > this.best * 1.14;
    this.slow = late ? this.slow + 1 : 0;
    if (!late) this.before = undefined;
    if (this.slow < 3) return late ? undefined : this.recover();
    this.slow = this.steady = 0;
    const { before } = this;
    if (before && before.steps > 1) {
      this.before = undefined;
      if (average > before.average * 0.93) {
        // Something else slows the computer down, so the nicer picture stays.
        this.rest = REST;
        if (before.effects > this.effects)
          return this.step(before.effects - this.effects);
        return;
      }
    }
    this.before ??= { average, effects: this.effects, steps: 0 };
    this.before.steps++;
    const softer = SOFTER.find((level) => level < this.sharpness.level - 0.01);
    if (softer) {
      this.sharpness.level = softer;
      // So much less to draw that it shows at once whether it helps.
      this.before.steps = 2;
      write(SHARPNESS, softer.toFixed(2));
      write(EFFECTS, this.effects + "/" + this.day);
      return "sharpness";
    }
    this.failed[this.effects]++;
    return this.step(-1);
  }

  /** The computer may only have been busy, so each level gets a second try. */
  private recover() {
    if (++this.steady < 8 || this.effects === FULL) return;
    this.steady = 0;
    if (this.failed[this.effects + 1] < 2) return this.step(1);
  }

  private step(by: number) {
    this.effects += by;
    write(EFFECTS, this.effects + "/" + this.day);
    return "effects" as const;
  }
}

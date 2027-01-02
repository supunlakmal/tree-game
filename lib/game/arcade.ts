import { GAME_DURATION_SECONDS } from "./config";
import {
  BOSS,
  levelAt, plural, remaining, type Level } from "./levels";
import { BURN_SECONDS, SURGE_SECONDS } from "./worldRules";
import type { MissionState } from "./missions";

export const worlds = [
  {
    name: "Tropical Sunset",
    cost: 0,
    ground: 0x2b2024,
    rim: 0xff5a2c,
    fog: 0x160d14,
    ambient: 0.35,
    palm: 0.34,
    hills: ["#331820", "#1b0f18", "#0b0910"],
    sky: ["#01040c", "#050b1c", "#10152d", "#3a1b30", "#b02d1b", "#ff6d28"],
  },
  {
    name: "Neon City",
    cost: 200,
    ground: 0x442860,
    rim: 0xff55db,
    fog: 0x212048,
    ambient: 0.8,
    palm: 0.55,
    hills: ["#3b2060", "#241443", "#140f36"],
    sky: ["#00051e", "#09092b", "#161056", "#502989", "#ac46df", "#54ecff"],
  },
  {
    name: "Arabian Desert",
    cost: 500,
    ground: 0xd09555,
    rim: 0xffcc87,
    fog: 0xba6948,
    ambient: 0.9,
    palm: 0.8,
    hills: ["#a5613f", "#7c4534", "#4a2a2a"],
    sky: ["#142139", "#17557a", "#6194a0", "#f1aa68", "#ff9442", "#ffdc82"],
  },
  {
    name: "Frozen Wilderness",
    cost: 900,
    ground: 0xb6d9ff,
    rim: 0xbceeff,
    fog: 0x547ca0,
    ambient: 0.8,
    palm: 0.75,
    hills: ["#6f8fae", "#466684", "#263d58"],
    sky: ["#010b26", "#032145", "#156079", "#54c4ac", "#678ec6", "#ffc5df"],
  },
  {
    name: "Volcanic Island",
    cost: 1500,
    ground: 0x482932,
    rim: 0xff450d,
    fog: 0x61212b,
    ambient: 0.55,
    palm: 0.42,
    hills: ["#4a1a20", "#2c1118", "#170b12"],
    sky: ["#080712", "#151422", "#2f1728", "#741e30", "#ee3715", "#ffc136"],
  },
  {
    name: "Low-Gravity Moon",
    cost: 2400,
    ground: 0x898995,
    rim: 0xceccff,
    fog: 0x262337,
    ambient: 0.6,
    palm: 0.6,
    hills: ["#4b4a5c", "#312f42", "#1b1a28"],
    sky: ["#010008", "#020012", "#090819", "#13132b", "#372956", "#887aba"],
  },
];
export const cars = [
  { name: "Comet GT", cost: 0, speed: 3 },
  { name: "Viper RS", cost: 300, speed: 3.45 },
  { name: "Solar X", cost: 1200, speed: 3.9 },
];
export const paints = ["#9aa7b8", "#ff3b22", "#00e7f7", "#ffb31b", "#ba75ff"];
export const powers = ["Nitro", "Magnet", "Shield", "Blast", "Ramp"] as const;
export type Power = (typeof powers)[number];
export const isPower = (name: string): name is Power =>
  (powers as readonly string[]).includes(name);
export const defaultProfile = {
  coins: 0,
  world: 0,
  car: 0,
  paint: 0,
  best: 0,
  bestLevel: 0,
  missions: {
    date: "",
    progress: [0, 0, 0],
    claimed: [false, false, false],
  } as MissionState,
  ghost: true,
  owned: [cars[0].name, worlds[0].name],
};
export type Profile = typeof defaultProfile;
export type Item = (typeof cars)[number] | (typeof worlds)[number];

// Items used to open once the balance reached these amounts. Only for upgrading
// profiles saved before coins were spent.
const oldPrices: Record<string, number> = {
  "Viper RS": 35,
  "Solar X": 105,
  "Neon City": 25,
  "Arabian Desert": 55,
  "Frozen Wilderness": 95,
  "Volcanic Island": 150,
  "Low-Gravity Moon": 220,
};

export function upgradeProfile(saved: Partial<Profile>): Profile {
  const next = { ...defaultProfile, ...saved };
  if (saved.owned) return next;
  const opened = Object.keys(oldPrices).filter(
    (name) => oldPrices[name] <= next.coins,
  );
  next.owned = [
    ...new Set([
      ...defaultProfile.owned,
      cars[next.car].name,
      worlds[next.world].name,
      ...opened,
    ]),
  ];
  return next;
}

/** The profile after the purchase, or null when it is not possible. */
export function buy(driver: Profile, item: Item): Profile | null {
  if (driver.owned.includes(item.name) || driver.coins < item.cost) return null;
  return {
    ...driver,
    coins: driver.coins - item.cost,
    owned: [...driver.owned, item.name],
  };
}
const profileKey = (name: string) => "palmageddon-v1:" + name.toLowerCase();

export function profile(name: string): Profile {
  try {
    return upgradeProfile(
      JSON.parse(localStorage.getItem(profileKey(name)) || "{}"),
    );
  } catch {
    return { ...defaultProfile };
  }
}
export const hasProfile = (name: string) =>
  localStorage.getItem(profileKey(name)) !== null;
export const removeProfile = (name: string) =>
  localStorage.removeItem(profileKey(name));
export function saveProfile(name: string, data: Profile) {
  localStorage.setItem(profileKey(name), JSON.stringify(data));
}

/** Moments the engine turns into sound and camera effects. */
export type Cue =
  | { kind: "chain"; value: number }
  | { kind: "pickup"; power: Power }
  | { kind: "gold" | "wreck" | "bust" | "jump" | "level" | "tick" | "boss" }
  | { kind: "surge" | "burn" | "storm" | "portal" };
export type Tone =
  "palm" | "gold" | "drift" | "pickup" | "patrol" | "bust" | "jump";

export class Round {
  level = 1;
  rules = levelAt(1);
  readonly cues: Cue[] = [];
  tone: Tone = "palm";
  private counted = 0;
  private levelHits = 0;
  private levelStart = 0;
  /** End of the short burst from a boost pad. */
  surgeUntil = 0;
  /** The boss cannot be hit, or hit the player, before this time. */
  bossSafe = 0;
  get protected() {
    return (
      this.shield > this.elapsed ||
      this.nitro > this.elapsed ||
      this.blast > this.elapsed
    );
  }
  time = GAME_DURATION_SECONDS;
  elapsed = 0;
  hits = 0;
  gold = 0;
  drifts = 0;
  wrecks = 0;
  jumps = 0;
  score = 0;
  coins = 0;
  chain = 0;
  longest = 0;
  lastHit = -10;
  nitro = 0;
  shield = 0;
  magnet = 0;
  blast = 0;
  event = 0;
  message = "";
  cops = 0;
  get multiplier() {
    return this.chain >= 10 ? 5 : 1 + Math.floor(this.chain / 3);
  }
  tick(dt: number) {
    this.elapsed += dt;
    const before = Math.ceil(this.time);
    this.time = Math.max(0, this.time - dt);
    const now = Math.ceil(this.time);
    if (now < before && now > 0 && now <= 10) this.cues.push({ kind: "tick" });
    if (this.elapsed - this.lastHit > 4) this.chain = 0;
  }
  /** Chains only count palms hit since the level began. */
  get progress() {
    const { kind, target } = this.rules.goal;
    return Math.min(
      target,
      kind === "chain" ? Math.min(this.chain, this.levelHits) : this.counted,
    );
  }
  private advance() {
    if (this.progress < this.rules.goal.target) return;
    if (this.rules.goal.kind === "boss") {
      this.wrecks++;
      this.score += BOSS.score;
      this.coins += BOSS.coins;
      this.notify("Boss wrecked +" + BOSS.score, "patrol");
    }
    this.score += 1000 * this.level;
    this.coins += 5 + this.level;
    this.time += this.rules.bonusSeconds;
    this.level++;
    this.rules = levelAt(this.level);
    this.counted = this.levelHits = 0;
    this.levelStart = this.elapsed;
    this.cues.push({ kind: "level" });
  }
  notify(message: string, tone: Tone) {
    this.tone = tone;
    this.message = message;
    this.event++;
  }
  smash(count: number, gold: number, drift: boolean) {
    let points = 0;
    this.lastHit = this.elapsed;
    for (let i = 0; i < count; i++) {
      this.hits++;
      this.chain++;
      points += (i < gold ? 1000 : 100) * this.multiplier * (drift ? 2 : 1);
    }
    this.longest = Math.max(this.longest, this.chain);
    this.coins += count + gold * 4;
    this.score += points;
    const seconds = count * this.rules.secondsPerPalm;
    this.time += seconds;
    this.notify(
      (gold ? "Gold! " : "") +
        (drift ? "Drift ×2 " : "") +
        "+" +
        points +
        "  +" +
        Number(seconds.toFixed(1)) +
        "s",
      gold ? "gold" : drift ? "drift" : "palm",
    );
    this.cues.push(
      gold ? { kind: "gold" } : { kind: "chain", value: this.chain },
    );
    this.gold += gold;
    if (drift) this.drifts += count;
    this.levelHits += count;
    const { kind } = this.rules.goal;
    if (kind === "palms") this.counted += count;
    if (kind === "gold") this.counted += gold;
    if (kind === "drift" && drift) this.counted += count;
    this.advance();
  }
  pickup(kind: Power) {
    if (kind === "Nitro") this.nitro = this.elapsed + 4;
    if (kind === "Magnet") this.magnet = this.elapsed + 7;
    if (kind === "Shield") this.shield = this.elapsed + 8;
    if (kind === "Blast") this.blast = this.elapsed + 0.55;
    this.notify(kind + "!", "pickup");
    this.cues.push({ kind: "pickup", power: kind });
  }
  crash() {
    if (this.protected) {
      this.wrecks++;
      this.score += 2500;
      this.coins += 5;
      this.notify("Patrol wrecked +2500", "patrol");
      this.cues.push({ kind: "wreck" });
      if (this.rules.goal.kind === "wreck") this.counted++;
      this.advance();
      return true;
    }
    return this.bust();
  }
  /** Contact with the boss. Returns whether the player won the exchange. */
  strikeBoss() {
    this.bossSafe = this.elapsed + BOSS.safe;
    if (!this.protected) return this.bust();
    this.time += BOSS.hitSeconds;
    this.counted++;
    this.notify("Boss hit +" + BOSS.hitSeconds + "s", "patrol");
    this.cues.push({ kind: "boss" });
    this.advance();
    return true;
  }
  private bust() {
    this.chain = 0;
    this.time = Math.max(0, this.time - 4);
    this.notify("Busted −4s", "bust");
    this.cues.push({ kind: "bust" });
    return false;
  }
  surge() {
    this.surgeUntil = this.elapsed + SURGE_SECONDS;
    this.notify("Boost!", "pickup");
    this.cues.push({ kind: "surge" });
  }
  /** Lava contact. A shield blocks it. */
  burn() {
    if (this.shield > this.elapsed) return false;
    this.time = Math.max(0, this.time - BURN_SECONDS);
    this.notify("Lava −" + BURN_SECONDS + "s", "bust");
    this.cues.push({ kind: "burn" });
    return true;
  }
  warnStorm() {
    this.notify("Sandstorm coming", "drift");
    this.cues.push({ kind: "storm" });
  }
  land(points = 0) {
    this.jumps++;
    this.time += 5;
    this.score += points;
    this.notify(
      "Perfect jump +5s" + (points ? " +" + points : ""),
      "jump",
    );
    this.cues.push({ kind: "jump" });
  }
  hud() {
    const active = [
      ["Nitro", this.nitro, 4],
      ["Shield", this.shield, 8],
      ["Magnet", this.magnet, 7],
    ] as const;
    return {
      level: this.level,
      goal: this.rules.goal,
      progress: this.progress,
      banner: this.level > 1 && this.elapsed - this.levelStart < 1.6,
      tone: this.tone,
      hits: this.hits,
      gold: this.gold,
      drifts: this.drifts,
      wrecks: this.wrecks,
      jumps: this.jumps,
      score: this.score,
      coins: this.coins,
      chain: this.chain,
      longest: this.longest,
      multiplier: this.multiplier,
      time: Math.ceil(this.time),
      elapsed: this.elapsed,
      event: this.event,
      message: this.message,
      cops: this.cops,
      // Share of the four second window left to extend the chain.
      chainLeft: this.chain
        ? Math.max(0, 1 - (this.elapsed - this.lastHit) / 4)
        : 0,
      buffs: active
        .filter(([, end]) => end > this.elapsed)
        .map(([name, end, length]) => ({
          name,
          seconds: Math.ceil(end - this.elapsed),
          left: (end - this.elapsed) / length,
        })),
    };
  }
}
export type Hud = ReturnType<Round["hud"]> & {
  speed: number;
  storm: number;
  /** Name of the place just reached, for a moment. */
  arrival: string;
};

/** The closest thing to aim for next: the unfinished level or an unlock. */
export function nextTarget(
  run: { level: number; goal: Level["goal"]; progress: number },
  coins: number,
  owned: string[],
) {
  const { kind, target } = run.goal;
  const unlock = [...cars, ...worlds]
    .filter((item) => item.cost > coins && !owned.includes(item.name))
    .sort((a, b) => a.cost - b.cost)[0];
  if (unlock && coins / unlock.cost > run.progress / target)
    return plural(unlock.cost - coins, "coin") + " to " + unlock.name;
  return (
    remaining(kind, target - run.progress) + " from Level " + (run.level + 1)
  );
}

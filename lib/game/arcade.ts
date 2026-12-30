import { GAME_DURATION_SECONDS } from "./config";

export const worlds = [
  {
    name: "Tropical Sunset",
    cost: 0,
    ground: 0x725059,
    rim: 0xff9c69,
    fog: 0x422e46,
    sky: ["#030915", "#09182e", "#183354", "#565075", "#cd6260", "#ffad68"],
  },
  {
    name: "Neon City",
    cost: 25,
    ground: 0x442860,
    rim: 0xff55db,
    fog: 0x212048,
    sky: ["#00051e", "#09092b", "#161056", "#502989", "#ac46df", "#54ecff"],
  },
  {
    name: "Arabian Desert",
    cost: 55,
    ground: 0xd09555,
    rim: 0xffcc87,
    fog: 0xba6948,
    sky: ["#142139", "#17557a", "#6194a0", "#f1aa68", "#ff9442", "#ffdc82"],
  },
  {
    name: "Frozen Wilderness",
    cost: 95,
    ground: 0xb6d9ff,
    rim: 0xbceeff,
    fog: 0x547ca0,
    sky: ["#010b26", "#032145", "#156079", "#54c4ac", "#678ec6", "#ffc5df"],
  },
  {
    name: "Volcanic Island",
    cost: 150,
    ground: 0x482932,
    rim: 0xff450d,
    fog: 0x61212b,
    sky: ["#080712", "#151422", "#2f1728", "#741e30", "#ee3715", "#ffc136"],
  },
  {
    name: "Low-Gravity Moon",
    cost: 220,
    ground: 0x898995,
    rim: 0xceccff,
    fog: 0x262337,
    sky: ["#010008", "#020012", "#090819", "#13132b", "#372956", "#887aba"],
  },
];
export const cars = [
  { name: "Comet GT", cost: 0, speed: 3 },
  { name: "Viper RS", cost: 35, speed: 3.45 },
  { name: "Solar X", cost: 105, speed: 3.9 },
];
export const paints = ["#c9d5e3", "#ff3b22", "#00e7f7", "#ffb31b", "#ba75ff"];
export const powers = ["Nitro", "Magnet", "Shield", "Blast", "Ramp"] as const;
export type Power = (typeof powers)[number];
export const defaultProfile = {
  coins: 0,
  world: 0,
  car: 0,
  paint: 0,
  best: 0,
  daily: "",
  ghost: true,
};
export type Profile = typeof defaultProfile;
const profileKey = (name: string) => "palmageddon-v1:" + name.toLowerCase();

export function profile(name: string): Profile {
  try {
    return {
      ...defaultProfile,
      ...JSON.parse(localStorage.getItem(profileKey(name)) || "{}"),
    };
  } catch {
    return { ...defaultProfile };
  }
}
export function saveProfile(name: string, data: Profile) {
  localStorage.setItem(profileKey(name), JSON.stringify(data));
}
export function challenge() {
  const date = new Date().toISOString().slice(0, 10);
  return { date, goal: 12 + (Math.floor(Date.parse(date) / 86400000) % 5) * 2 };
}

export class Round {
  time = GAME_DURATION_SECONDS;
  elapsed = 0;
  hits = 0;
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
    this.time = Math.max(0, this.time - dt);
    if (this.elapsed - this.lastHit > 4) this.chain = 0;
  }
  notify(message: string) {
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
    this.time += count;
    this.notify(
      (gold ? "Gold! " : "") +
        (drift ? "Drift ×2 " : "") +
        "+" +
        points +
        "  +" +
        count +
        "s",
    );
  }
  pickup(kind: Power) {
    if (kind === "Nitro") this.nitro = this.elapsed + 4;
    if (kind === "Magnet") this.magnet = this.elapsed + 7;
    if (kind === "Shield") this.shield = this.elapsed + 8;
    if (kind === "Blast") this.blast = this.elapsed + 0.55;
    this.notify(kind + "!");
  }
  crash() {
    if (
      this.shield > this.elapsed ||
      this.nitro > this.elapsed ||
      this.blast > this.elapsed
    ) {
      this.score += 2500;
      this.coins += 5;
      this.notify("Patrol wrecked +2500");
      return true;
    }
    this.chain = 0;
    this.time = Math.max(0, this.time - 4);
    this.notify("Busted −4s");
    return false;
  }
  hud() {
    const active = [
      ["Nitro", this.nitro],
      ["Shield", this.shield],
      ["Magnet", this.magnet],
    ] as const;
    return {
      hits: this.hits,
      score: this.score,
      coins: this.coins,
      chain: this.chain,
      longest: this.longest,
      multiplier: this.multiplier,
      time: Math.ceil(this.time),
      event: this.event,
      message: this.message,
      cops: this.cops,
      buffs: active
        .filter(([, end]) => end > this.elapsed)
        .map(([name, end]) => name + " " + Math.ceil(end - this.elapsed) + "s")
        .join(" · "),
    };
  }
}
export type Hud = ReturnType<Round["hud"]>;

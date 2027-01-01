/** What one run contributes to the missions. */
export interface RunStats {
  hits: number;
  gold: number;
  drifts: number;
  wrecks: number;
  jumps: number;
  level: number;
  longest: number;
  score: number;
}
export interface Mission {
  kind: keyof RunStats;
  target: number;
  label: string;
  coins: number;
}
export interface MissionState {
  date: string;
  progress: number[];
  claimed: boolean[];
}

const coins = [20, 40, 80];
// Easy, medium and hard pools. One mission comes from each.
const pools: [keyof RunStats, number, string][][] = [
  [
    ["hits", 30, "Smash 30 palms"],
    ["drifts", 10, "Drift into 10 palms"],
    ["jumps", 1, "Land a perfect jump"],
    ["level", 3, "Reach Level 3"],
  ],
  [
    ["gold", 5, "Smash 5 gold palms"],
    ["wrecks", 3, "Wreck 3 patrols"],
    ["longest", 15, "Chain 15 palms"],
    ["level", 6, "Reach Level 6"],
  ],
  [
    ["score", 100000, "Score 100,000 in one run"],
    ["wrecks", 8, "Wreck 8 patrols"],
    ["hits", 250, "Smash 250 palms"],
    ["longest", 25, "Chain 25 palms"],
  ],
];
// These keep the day's best run; everything else adds up over the day.
const bestOf: (keyof RunStats)[] = ["level", "longest", "score"];

export const today = () => new Date().toISOString().slice(0, 10);

/** The same three missions for everyone on a given UTC date. */
export function missionsFor(date: string): Mission[] {
  let seed = Math.floor(Date.parse(date) / 86400000) % 2147483647;
  const used: string[] = [];
  return pools.map((pool, tier) => {
    const open = pool.filter(([kind]) => !used.includes(kind));
    seed = (seed * 48271 + 11) % 2147483647;
    const [kind, target, label] = open[Math.floor(seed / 1000) % open.length];
    used.push(kind);
    return { kind, target, label, coins: coins[tier] };
  });
}

/** Saved progress, or a fresh start when it belongs to another day. */
export function missionState(saved: MissionState, date: string): MissionState {
  return saved.date === date
    ? saved
    : { date, progress: [0, 0, 0], claimed: [false, false, false] };
}

export function applyRun(saved: MissionState, date: string, run: RunStats) {
  const before = missionState(saved, date);
  const missions = missionsFor(date);
  const progress = missions.map(({ kind, target }, i) =>
    Math.min(
      target,
      bestOf.includes(kind)
        ? Math.max(before.progress[i], run[kind])
        : before.progress[i] + run[kind],
    ),
  );
  const done = missions.map(({ target }, i) => progress[i] >= target);
  return {
    state: { date, progress, claimed: done } as MissionState,
    coins: missions.reduce(
      (sum, mission, i) =>
        sum + (done[i] && !before.claimed[i] ? mission.coins : 0),
      0,
    ),
  };
}

import {
  cars,
  defaultProfile,
  paints,
  upgradeProfile,
  worlds,
  type Profile,
  type Visit,
} from "./arcade";
import { SEASON } from "./config";
import { applyRun, type RunStats } from "./missions";
import { scenes } from "./scenes";

/** Coins for every star a place did not have yet. */
const STAR_COINS = 10;

function addStars(saved: number[] | undefined, visits: Visit[]) {
  const stars = scenes.map((_, i) => saved?.[i] ?? 0);
  let gained = 0;
  for (const { place, stars: earned } of visits) {
    gained += Math.max(0, earned - stars[place]);
    stars[place] = Math.max(stars[place], earned);
  }
  return { stars, gained };
}

/** Adds a finished run to a profile. The browser and server share this. */
export function settleRun(
  saved: Profile,
  run: RunStats & { coins: number; visits?: Visit[] },
  date: string,
) {
  const driver = upgradeProfile(saved);
  const { stars, gained } = addStars(driver.stars, run.visits ?? []);
  const daily = applyRun(driver.missions, date, run);
  const earned = run.coins + daily.coins + gained * STAR_COINS;
  const profile: Profile = {
    ...driver,
    coins: driver.coins + earned,
    best: Math.max(driver.best, run.score),
    bestLevel: Math.max(driver.bestLevel, run.level),
    missions: daily.state,
    stars,
  };
  const affordable = [...cars, ...worlds]
    .filter(
      (item) =>
        !driver.owned.includes(item.name) &&
        item.cost > driver.coins &&
        item.cost <= profile.coins,
    )
    .map((item) => item.name);
  return { profile, earned, missionCoins: daily.coins, newStars: gained, affordable };
}

const whole = (value: unknown, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value as number))) : 0;

/** Equips only items the driver owns. */
export function equip(
  driver: Profile,
  change: Partial<Record<"car" | "world" | "paint" | "ghost", unknown>>,
): Profile {
  const next = { ...driver };
  const { car, world, paint, ghost } = change;
  if (cars[car as number] && driver.owned.includes(cars[car as number].name))
    next.car = car as number;
  if (worlds[world as number] && driver.owned.includes(worlds[world as number].name))
    next.world = world as number;
  if (paints[paint as number]) next.paint = paint as number;
  if (typeof ghost === "boolean") next.ghost = ghost;
  return next;
}

/**
 * Progress made on a device before it had an online account. It cannot be
 * checked, so it is trusted once and capped.
 */
export function importProfile(input: unknown): Profile {
  const raw = (input && typeof input === "object" ? input : {}) as Partial<Profile>;
  const known = [...cars, ...worlds].map((item) => item.name);
  const indexes = {
    car: cars[raw.car as number] ? raw.car! : 0,
    world: worlds[raw.world as number] ? raw.world! : 0,
  };
  const coins = whole(raw.coins, 5000);
  const upgraded = upgradeProfile({
    ...indexes,
    coins,
    ...(Array.isArray(raw.owned) ? { owned: raw.owned } : {}),
  });
  const owned = known.filter(
    (name) =>
      defaultProfile.owned.includes(name) || upgraded.owned.includes(name),
  );
  return equip(
    {
      ...defaultProfile,
      coins,
      owned,
      best: raw.season === SEASON ? whole(raw.best, 1e7) : 0,
      bestLevel: raw.season === SEASON ? whole(raw.bestLevel, 200) : 0,
      stars: scenes.map((_, i) =>
        Array.isArray(raw.stars) ? whole(raw.stars[i], 3) : 0,
      ),
    },
    { ...indexes, paint: raw.paint, ghost: raw.ghost },
  );
}

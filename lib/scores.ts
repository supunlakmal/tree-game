import { SEASON } from "./game/config";
import { supabase } from "./supabase";

export interface BoardRow {
  place: number;
  username: string;
  country: string | null;
  score: number;
  level: number;
  world: number;
}
export interface BoardFilter {
  /** Omit for every world. */
  world?: number;
  /** Omit for the whole season. */
  days?: number;
}

const localKey = "palmageddon-scores-s" + SEASON;
type LocalScore = Omit<BoardRow, "place" | "country"> & { at: number };

function localScores(): LocalScore[] {
  try {
    return JSON.parse(localStorage.getItem(localKey) || "[]");
  } catch {
    return [];
  }
}

export function saveLocalScore(entry: Omit<LocalScore, "at">) {
  try {
    localStorage.setItem(
      localKey,
      JSON.stringify([{ ...entry, at: Date.now() }, ...localScores()].slice(0, 500)),
    );
    return true;
  } catch {
    return false;
  }
}

function localTop({ world, days = Infinity }: BoardFilter): BoardRow[] {
  const since = Date.now() - days * 86400000;
  const best = new Map<string, LocalScore>();
  for (const entry of localScores()) {
    if (entry.at < since || (world !== undefined && entry.world !== world)) continue;
    if (entry.score > (best.get(entry.username)?.score ?? -1))
      best.set(entry.username, entry);
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((entry, i) => ({ ...entry, country: null, place: i + 1 }));
}

/** Top ten drivers. Throws when the server cannot be reached. */
export async function topScores(filter: BoardFilter): Promise<BoardRow[]> {
  if (!supabase) return localTop(filter);
  const { data, error } = await supabase.rpc("leaderboard", {
    p_season: SEASON,
    p_world: filter.world ?? null,
    p_days: filter.days ?? null,
  });
  if (error) throw new Error(error.message);
  return data as BoardRow[];
}

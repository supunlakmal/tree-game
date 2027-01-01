import {
  hasProfile,
  profile,
  removeProfile,
  saveProfile,
  type Item,
  type Profile,
} from "@/lib/game/arcade";
import type { Submission } from "@/lib/game/submission";
import { setStoredUsername } from "./auth";
import { supabase } from "./supabase";

// The browser keeps a copy of the profile so the game still works offline.
// Once a driver is online, the server's copy wins.
const ONLINE = "palmageddon-online";
const PENDING = "palmageddon-pending";

interface DriverReply {
  username: string;
  profile: Profile;
}
type Result =
  | { ok: true; data: DriverReply }
  | { ok: false; status: number; error: string };

const offline: Result = { ok: false, status: 0, error: "No connection" };

async function request(path: string, body?: unknown): Promise<Result> {
  if (!supabase) return offline;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return { ok: false, status: 401, error: "Sign in first" };
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + data.session.access_token,
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(40_000),
    });
    const json = await response.json();
    return response.ok
      ? { ok: true, data: json }
      : { ok: false, status: response.status, error: json.error };
  } catch {
    return offline;
  }
}

function adopt({ username, profile: saved }: DriverReply) {
  const before = localStorage.getItem(ONLINE);
  // After a rename, the copy under the old name is out of date.
  if (before && before !== username.toLowerCase()) removeProfile(before);
  setStoredUsername(username);
  localStorage.setItem(ONLINE, username.toLowerCase());
  saveProfile(username, saved);
}

export const isOnline = (name: string) =>
  !!supabase && localStorage.getItem(ONLINE) === name.toLowerCase();

/**
 * Starts playing under a name. Without a connection the game still starts and
 * progress stays on this device.
 */
export function startDriver(name: string): Promise<string | null> {
  // A slow connection finishes in the background while the game starts.
  return Promise.race([
    claimDriver(name),
    new Promise<null>((done) => setTimeout(() => done(null), 8000)),
  ]);
}

async function claimDriver(name: string): Promise<string | null> {
  if (!supabase) return null;
  // Someone else who shares this device keeps their own saved progress here.
  const online = localStorage.getItem(ONLINE);
  if (online && !isOnline(name) && hasProfile(name)) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) return null;
  }
  // Runs saved while offline must count before the server's copy replaces ours.
  const waiting = await sendRuns();
  if (waiting === "waiting") return null;
  const result = await request("/api/driver", {
    action: "claim",
    username: name,
    local: profile(name),
  });
  if (result.ok) adopt(result.data);
  else if (result.status === 409 || result.status === 400) return result.error;
  return null;
}

/** Loads the signed-in driver, for example after following an email link. */
export async function restoreDriver() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  await sendRuns();
  if (pending().length) return null;
  const result = await request("/api/driver");
  if (!result.ok) return null;
  adopt(result.data);
  return result.data.username;
}

export async function changeDriver(
  name: string,
  change: Partial<Pick<Profile, "car" | "world" | "paint" | "ghost">>,
) {
  const result = await request("/api/driver", { action: "equip", ...change });
  if (result.ok) adopt(result.data);
}

export async function buyOnline(kind: "car" | "world", item: Item) {
  const result = await request("/api/driver", {
    action: "buy",
    kind,
    item: item.name,
  });
  if (result.ok) adopt(result.data);
  return result.ok ? null : result.error;
}

function pending(): Submission[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING) || "[]");
  } catch {
    return [];
  }
}

/** Queue first, so a run survives a closed tab or a lost connection. */
export function queueRun(run: Submission) {
  localStorage.setItem(PENDING, JSON.stringify([...pending(), run].slice(-10)));
}

let sending: Promise<RunStatus> | null = null;
export type RunStatus = "saved" | "waiting" | "refused" | "outdated";

/** Sends queued runs in order. Returns how the last one went. */
export function sendRuns(): Promise<RunStatus> {
  sending ??= (async () => {
    let status: RunStatus = "saved";
    for (let next = pending()[0]; next; next = pending()[0]) {
      const result = await request("/api/runs", next);
      if (result.ok) {
        adopt(result.data);
        status = "saved";
      } else if (result.status === 409) status = "saved";
      else if (result.status === 426) status = "outdated";
      else if (result.status === 422 || result.status === 404)
        status = "refused";
      else return "waiting";
      localStorage.setItem(PENDING, JSON.stringify(pending().slice(1)));
    }
    return status;
  })().finally(() => {
    sending = null;
  });
  return sending;
}

/** The account's email, or null while it only lives in this browser. */
export async function accountEmail() {
  const { data } = (await supabase?.auth.getSession()) ?? {};
  return data?.session?.user.email ?? null;
}

const returnTo = () => location.origin;

/** Attach an email so the account can be opened on another device. */
export async function linkEmail(email: string) {
  const { error } = await supabase!.auth.updateUser(
    { email },
    { emailRedirectTo: returnTo() },
  );
  return error?.message ?? null;
}

/** Send a sign-in link to an account that already has an email. */
export async function emailSignIn(email: string) {
  const { error } = await supabase!.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: returnTo() },
  });
  return error?.message ?? null;
}

export async function signOut() {
  // Runs still waiting belong to this driver, not the next one.
  await sendRuns();
  await supabase?.auth.signOut();
  localStorage.removeItem(PENDING);
  localStorage.removeItem(ONLINE);
}

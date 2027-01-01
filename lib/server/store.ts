import { createClient } from "@supabase/supabase-js";
import type { Profile } from "@/lib/game/arcade";

// The secret key skips every table rule, so this file is for the server only.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin =
  url && secret
    ? createClient(url, secret, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export interface Driver {
  username: string;
  progress: Profile;
  version: number;
}

export const fail = (status: number, error: string) =>
  Response.json({ error }, { status });

/** The signed-in user's id, or the response to send instead. */
export async function requireUser(request: Request): Promise<string | Response> {
  if (!admin) return fail(503, "Online saving is not set up");
  const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return fail(401, "Sign in first");
  const { data, error } = await admin.auth.getUser(token);
  if (data.user) return data.user.id;
  // A sign-in service that is down says nothing about this player.
  const refused = error?.status && error.status >= 400 && error.status < 500;
  return refused ? fail(401, "Sign in again") : fail(503, "Try again later");
}

/** Calls a database function. Duplicate keys return "duplicate". */
export async function call(
  name: "driver_get" | "driver_claim" | "driver_save" | "record_run",
  args: Record<string, unknown>,
): Promise<Driver | null | "duplicate"> {
  const { data, error } = await admin!.rpc(name, args);
  if (error?.code === "23505") return "duplicate";
  if (error) throw new Error(name + ": " + error.message);
  return data as Driver | null;
}

export const reply = (driver: Driver, extra = {}) =>
  Response.json({ username: driver.username, profile: driver.progress, ...extra });

/** Reads JSON with a size limit. */
export async function readBody(request: Request, limit: number) {
  const text = await request.text();
  if (text.length > limit) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

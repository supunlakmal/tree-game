import { createHash } from "node:crypto";
import { cars, worlds } from "@/lib/game/arcade";
import { SEASON } from "@/lib/game/config";
import { today } from "@/lib/game/missions";
import { settleRun } from "@/lib/game/progress";
import {
  RULES_VERSION,
  packKeys,
  parseSubmission,
  replayRun,
} from "@/lib/game/submission";
import { call, fail, readBody, reply, requireUser } from "@/lib/server/store";

export const maxDuration = 30;

// Replaying takes processor time, so limit how often one player can ask. This
// is per server instance; it slows abuse down rather than ruling it out.
const recent = new Map<string, number[]>();
function tooMany(user: string) {
  const now = Date.now();
  const times = (recent.get(user) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= 10) return true;
  if (recent.size > 5000) recent.clear();
  recent.set(user, [...times, now]);
  return false;
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const run = parseSubmission(await readBody(request, 600_000));
  if (!run) return fail(422, "This run could not be read");
  if (run.rules !== RULES_VERSION)
    return fail(426, "The game was updated. Reload the page");
  if (tooMany(user)) return fail(429, "Too many runs at once");

  const owned = await call("driver_get", { p_user: user });
  if (!owned || owned === "duplicate") return fail(404, "No driver yet");
  if (
    !owned.progress.owned.includes(cars[run.car].name) ||
    !owned.progress.owned.includes(worlds[run.world].name)
  )
    return fail(422, "This driver does not own that car or world");

  // The browser's own score is never used. This one is worked out here.
  const result = replayRun(run);
  if (!result) return fail(422, "This run could not be confirmed");
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        run.world,
        run.car,
        run.seed,
        run.reduce,
        packKeys(run.inputs),
      ]),
    )
    .digest("hex");

  for (let attempt = 0; attempt < 3; attempt++) {
    const driver = attempt ? await call("driver_get", { p_user: user }) : owned;
    if (!driver || driver === "duplicate") return fail(404, "No driver yet");
    const saved = await call("record_run", {
      p_user: user,
      p_version: driver.version,
      p_progress: settleRun(driver.progress, result, today()).profile,
      p_season: SEASON,
      p_world: run.world,
      p_car: run.car,
      p_score: result.score,
      p_level: result.level,
      p_fingerprint: fingerprint,
    });
    if (saved === "duplicate") return fail(409, "This run is already saved");
    if (saved) return reply(saved, { score: result.score });
  }
  return fail(503, "Busy, try again");
}

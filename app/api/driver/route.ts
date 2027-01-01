import { validateUsername } from "@/lib/auth";
import { buy, cars, worlds, type Profile } from "@/lib/game/arcade";
import { equip, importProfile } from "@/lib/game/progress";
import { call, fail, readBody, reply, requireUser } from "@/lib/server/store";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const driver = await call("driver_get", { p_user: user });
  return driver && driver !== "duplicate" ? reply(driver) : fail(404, "No driver yet");
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const body = await readBody(request, 20_000);
  if (!body) return fail(400, "Bad request");

  if (body.action === "claim") {
    const name = String(body.username ?? "").trim();
    const check = validateUsername(name);
    if (!check.valid) return fail(400, check.error ?? "Invalid name");
    // Set by the host when it knows the visitor's country.
    const country =
      request.headers.get("x-vercel-ip-country") ??
      request.headers.get("cf-ipcountry");
    const driver = await call("driver_claim", {
      p_user: user,
      p_username: name,
      p_country: country && /^[A-Z]{2}$/.test(country) ? country : null,
      p_progress: importProfile(body.local),
    });
    if (driver === "duplicate") return fail(409, "That name is taken");
    return driver ? reply(driver) : fail(500, "Could not save the driver");
  }

  // Another tab may save at the same moment, so try again on fresh data.
  for (let attempt = 0; attempt < 3; attempt++) {
    const driver = await call("driver_get", { p_user: user });
    if (!driver || driver === "duplicate") return fail(404, "No driver yet");
    let next: Profile | null;
    if (body.action === "equip") next = equip(driver.progress, body);
    else if (body.action === "buy") {
      const list = body.kind === "car" ? cars : worlds;
      const item = list.find(({ name }) => name === body.item);
      if (!item) return fail(400, "Unknown item");
      next = buy(driver.progress, item);
      if (!next) return fail(409, "Not enough coins");
      next = equip(next, {
        [body.kind === "car" ? "car" : "world"]: list.findIndex((i) => i === item),
      });
    } else return fail(400, "Unknown action");
    const saved = await call("driver_save", {
      p_user: user,
      p_version: driver.version,
      p_progress: next,
    });
    if (saved && saved !== "duplicate") return reply(saved);
  }
  return fail(503, "Busy, try again");
}

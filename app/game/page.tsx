"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MobileControls } from "@/components/MobileControls";
import {
  clearStoredUsername,
  getStoredUsername,
  updateLastPlayed,
  updateUserCountry,
} from "@/lib/auth";
import { detectUserCountry } from "@/lib/geo";
import { useGameEngine } from "@/lib/game/useGameEngine";
import {
  cars,
  worlds,
  profile,
  saveProfile,
  challenge,
  type Hud,
  type Profile,
} from "@/lib/game/arcade";
import { GAME_DURATION_SECONDS } from "@/lib/game/config";
import type { GameEngineOptions } from "@/lib/game/GameEngine";
import { saveScore } from "@/lib/scores";
import { supabase } from "@/lib/supabase";

function ghostKey(name: string, driver: Profile) {
  return "palm-path:" + name.toLowerCase() + ":" + driver.world;
}
export default function Game() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [options, setOptions] = useState<Omit<
    GameEngineOptions,
    "container"
  > | null>(null);
  const [reward, setReward] = useState("");
  const [best, setBest] = useState(false);
  const [copied, setCopied] = useState(false);
  const recording = useRef<number[]>([]);
  const finished = hud?.time === 0;
  const replay = !!options?.replay;
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("Saving score…");

  const saved = useRef(false);
  const onError = useCallback(() => setFailed(true), []);
  const engine = useGameEngine({ containerRef, options, onError });
  useEffect(() => {
    const player = getStoredUsername();
    if (!player) {
      router.replace("/");
      return;
    }
    setName(player);
    const driver = profile(player);
    let ghost: number[] = [];
    if (driver.ghost) {
      try {
        ghost =
          JSON.parse(localStorage.getItem(ghostKey(player, driver)) || "{}")
            .path || [];
      } catch {}
    }
    setOptions({ profile: driver, ghost, onHud: setHud });
    setMuted(localStorage.getItem("night-drive-muted") === "true");
    if (supabase) {
      void updateLastPlayed(player);
      detectUserCountry()
        .then((country) => {
          if (country) void updateUserCountry(player, country);
        })
        .catch(() => {});
    }
  }, [router]);

  useEffect(() => {
    if (!finished || saved.current || !options || replay || !hud) return;
    saved.current = true;
    recording.current = engine.current?.inputs || [];
    const driver = profile(name);
    const daily = challenge();
    const bonus =
      hud.hits >= daily.goal && driver.daily !== daily.date ? 15 : 0;
    const coins = driver.coins + hud.coins + bonus;
    setBest(hud.score > driver.best);
    const unlocks = [...cars, ...worlds]
      .filter((item) => item.cost > driver.coins && item.cost <= coins)
      .map((item) => item.name);
    try {
      saveProfile(name, {
        ...driver,
        coins,
        best: Math.max(driver.best, hud.score),
        daily: bonus ? daily.date : driver.daily,
      });
      setReward(
        "+" +
          (hud.coins + bonus) +
          " coins" +
          (bonus ? " · Daily complete" : "") +
          (unlocks.length ? " · Unlocked " + unlocks.join(", ") : ""),
      );
    } catch {
      setReward("Could not save coins");
    }
    try {
      const key = ghostKey(name, options.profile);
      if (
        hud.score > (JSON.parse(localStorage.getItem(key) || "{}").score ?? 0)
      ) {
        const path = engine.current?.encounters.path.map(
          (v) => Math.round(v * 1000) / 1000,
        );
        localStorage.setItem(key, JSON.stringify({ score: hud.score, path }));
      }
    } catch {
      /* A full browser cache should not block score saving. */
    }
    saveScore(name, hud.score).then((result) =>
      setStatus(
        result.success
          ? supabase
            ? "Score saved"
            : "Saved on this device"
          : "Could not save score",
      ),
    );
  }, [finished, name, hud, options, engine, replay]);

  useEffect(() => {
    if (name)
      engine.current?.audio.setMuted(
        localStorage.getItem("night-drive-muted") === "true",
      );
  }, [engine, name, options]);

  useEffect(() => {
    if (!name || finished || failed) return;
    if (paused) engine.current?.stop();
    else engine.current?.start();
    const hide = () => {
      if (document.hidden) setPaused(true);
    };
    const blur = () => setPaused(true);
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat) setPaused((p) => !p);
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", key);
    };
  }, [engine, paused, finished, failed, name]);

  const time = hud?.time ?? GAME_DURATION_SECONDS;
  const speed = hud?.speed ?? 0;
  const topSpeed = cars[options?.profile.car ?? 0].speed * 60 * 1.45;
  return (
    <main className="race">
      <div className="track" ref={containerRef} />
      {name && !finished && !failed && !paused && (
        <>
          <div className="hud">
            <div className="meter">
              <small>Score</small>
              <b key={hud?.score}>{(hud?.score ?? 0).toLocaleString()}</b>
            </div>
            <div className={time <= 15 ? "timer urgent" : "timer"}>
              {Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}
              <i
                style={{
                  transform:
                    "scaleX(" + Math.min(1, time / GAME_DURATION_SECONDS) + ")",
                }}
              />
            </div>
            <div className="race-actions">
              <button
                className="secondary"
                aria-label={muted ? "Enable sound" : "Mute sound"}
                onClick={() => {
                  engine.current?.audio.setMuted(!muted);
                  setMuted(!muted);
                  localStorage.setItem("night-drive-muted", String(!muted));
                }}
              >
                <svg
                  aria-hidden
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M11 4 5 9H2v6h3l6 5Z" />
                  <path
                    d={
                      muted
                        ? "m16 9 6 6m0-6-6 6"
                        : "M15 8q4 4 0 8m3-11q7 7 0 14"
                    }
                  />
                </svg>
              </button>
              <button
                className="secondary"
                aria-label="Pause"
                onClick={() => setPaused(true)}
              >
                Ⅱ
              </button>
            </div>
          </div>
          {hud && (
            <div className="telemetry">
              <div>
                {replay ? "Replay · " : ""}
                {hud.hits} palms · ◉ {hud.coins}
              </div>
              {hud.chain > 0 && (
                <div className="gauge gauge--chain">
                  <b>×{hud.multiplier}</b>
                  <span>{hud.chain} chain</span>
                  <i style={{ transform: "scaleX(" + hud.chainLeft + ")" }} />
                </div>
              )}
              {hud.cops > 0 && <strong>Patrol ×{hud.cops}</strong>}
              {hud.buffs.map((buff) => (
                <div
                  key={buff.name}
                  className={"gauge gauge--" + buff.name.toLowerCase()}
                >
                  <b>{buff.name}</b>
                  <span>{buff.seconds}s</span>
                  <i style={{ transform: "scaleX(" + buff.left + ")" }} />
                </div>
              ))}
            </div>
          )}
          {hud?.message && (
            <div className="point" key={hud.event}>
              {hud.message}
            </div>
          )}
          <div className="speedo">
            <svg viewBox="0 0 120 120" aria-hidden>
              <path pathLength="100" d="M26 94a48 48 0 1 1 68 0" />
              <path
                pathLength="100"
                d="M26 94a48 48 0 1 1 68 0"
                strokeDasharray={Math.min(100, (speed / topSpeed) * 100) + " 100"}
              />
            </svg>
            <b>{speed}</b>
            <small>km/h</small>
          </div>
          {!hud && (
            <div className="hint">
              <span>Press W or ↑ to drive</span>
              <span>Hold ↑ to drive</span>
            </div>
          )}
          {!replay && <MobileControls engineRef={engine} />}
        </>
      )}
      {(finished || paused || failed) && (
        <div className="veil">
          <section className="panel">
            <div className="kicker">
              {finished && best && !replay ? "New personal best" : name}
            </div>
            <h2>
              {failed
                ? "Graphics unavailable"
                : finished
                  ? replay
                    ? "Replay complete"
                    : "Time’s up"
                  : "Paused"}
            </h2>
            {failed ? (
              <p>Enable WebGL 2 and hardware acceleration, then try again.</p>
            ) : (
              <>
                <div className={best && finished ? "total total--best" : "total"}>
                  {(hud?.score ?? 0).toLocaleString()}
                  <small>points</small>
                </div>
                <dl className="stats">
                  <div>
                    <dt>Palms</dt>
                    <dd>{hud?.hits ?? 0}</dd>
                  </div>
                  <div>
                    <dt>Best chain</dt>
                    <dd>{hud?.longest ?? 0}</dd>
                  </div>
                  <div>
                    <dt>Coins</dt>
                    <dd>{hud?.coins ?? 0}</dd>
                  </div>
                </dl>
              </>
            )}
            {paused && !failed && (
              <div className="rules">
                <p>Palms +100 · Gold +1,000 · Drift ×2</p>
                <p>Hit another palm within 4s to chain. Reach 10 for ×5.</p>
                <p>
                  Patrol hits cost 4s. Ram them with nitro, shield or blast for
                  2,500 pts.
                </p>
                <p>
                  Magnet widens your reach. Take a ramp fast and land straight
                  for +5s.
                </p>
              </div>
            )}
            {finished && !replay && (
              <>
                <strong>{reward}</strong>
                <small>{status}</small>
              </>
            )}
            {finished && (
              <div className="result-actions">
                <button
                  className="secondary"
                  onClick={() => {
                    if (!options) return;
                    setHud(null);
                    setOptions({
                      ...options,
                      replay: recording.current,
                      ghost: [],
                    });
                  }}
                >
                  Replay
                </button>
                <button
                  className="secondary"
                  onClick={async () => {
                    const text =
                      "I scored " +
                      hud.score.toLocaleString() +
                      " points in Palmageddon! " +
                      location.origin;
                    try {
                      if (navigator.share) await navigator.share({ text });
                      else {
                        await navigator.clipboard.writeText(text);
                        setCopied(true);
                      }
                    } catch {
                      setStatus(text);
                    }
                  }}
                >
                  {copied ? "Copied!" : "Share"}
                </button>
              </div>
            )}
            <button
              className="primary"
              onClick={() =>
                paused && !failed && !finished
                  ? setPaused(false)
                  : window.location.reload()
              }
            >
              {failed ? "Retry" : finished ? "Race again" : "Resume"}
            </button>
            <button className="secondary" onClick={() => router.push("/")}>
              Main menu
            </button>
            <button
              onClick={() => {
                clearStoredUsername();
                router.replace("/");
              }}
            >
              Log out
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

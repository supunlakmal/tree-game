"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MobileControls } from "@/components/MobileControls";
import { RaceHud } from "@/components/RaceHud";
import { RaceResults } from "@/components/RaceResults";
import {
  clearStoredUsername,
  getStoredUsername,
} from "@/lib/auth";
import { useGameEngine } from "@/lib/game/useGameEngine";
import {
  cars,
  profile,
  saveProfile,
  nextTarget,
  type Hud,
  type Profile,
} from "@/lib/game/arcade";
import type { GameEngineOptions } from "@/lib/game/GameEngine";
import {
  graphics as choices,
  loadGraphics,
  saveGraphics,
  type Graphics,
} from "@/lib/game/quality";
import { today, type MissionState } from "@/lib/game/missions";
import { newSeed } from "@/lib/game/trip";
import { settleRun } from "@/lib/game/progress";
import { RULES_VERSION, packKeys } from "@/lib/game/submission";
import {
  accountEmail,
  isOnline,
  queueRun,
  sendRuns,
  signOut,
  type RunStatus,
} from "@/lib/online";
import { saveLocalScore } from "@/lib/scores";

// Enter works right away, without scrolling the score off small screens.
function focusQuietly(button: HTMLButtonElement | null) {
  button?.focus({ preventScroll: true });
}
const runStatus: Record<RunStatus, string> = {
  saved: "Score confirmed and on the leaderboard",
  waiting: "No connection. This run will be sent next time you play",
  refused: "This run could not be confirmed, so it was not ranked",
  outdated: "The game was updated. Reload the page to save scores",
};
function ghostKey(name: string, driver: Profile) {
  return (
    "palm-path-" + RULES_VERSION + ":" + name.toLowerCase() + ":" + driver.world
  );
}
function loadGhost(name: string, driver: Profile): number[] {
  if (!driver.ghost) return [];
  try {
    return (
      JSON.parse(localStorage.getItem(ghostKey(name, driver)) || "{}").path || []
    );
  } catch {
    return [];
  }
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
  const [target, setTarget] = useState("");
  const [missions, setMissions] = useState<MissionState | null>(null);
  const [music, setMusic] = useState(true);
  const [graphics, setGraphics] = useState<Graphics>("auto");
  const [canLeave, setCanLeave] = useState(false);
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
    setOptions({
      profile: driver,
      ghost: loadGhost(player, driver),
      onHud: setHud,
      seed: newSeed(driver.world),
    });
    setMusic(localStorage.getItem("night-drive-music") !== "false");
    setMuted(localStorage.getItem("night-drive-muted") === "true");
    setGraphics(loadGraphics());
    // Signing out of an account without an email would lose it for good.
    void accountEmail().then((email) =>
      setCanLeave(!isOnline(player) || !!email),
    );
  }, [router]);

  // A new options object rebuilds the engine, so no page reload is needed.
  const restart = useCallback(() => {
    const driver = profile(name);
    saved.current = false;
    setHud(null);
    setBest(false);
    setReward("");
    setTarget("");
    setMissions(null);
    setCopied(false);
    setStatus("Saving score…");
    setOptions({
      profile: driver,
      ghost: loadGhost(name, driver),
      onHud: setHud,
      seed: newSeed(driver.world),
    });
  }, [name]);

  useEffect(() => {
    if (!finished) return;
    const key = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "r" || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      restart();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [finished, restart]);

  useEffect(() => {
    if (!finished || saved.current || !options || replay || !hud) return;
    saved.current = true;
    recording.current = engine.current?.inputs || [];
    const driver = profile(name);
    const settled = settleRun(driver, hud, today());
    setMissions(settled.profile.missions);
    setBest(hud.score > driver.best);
    setTarget(nextTarget(hud, settled.profile.coins, driver.owned));
    const { earned, missionCoins, newStars, affordable } = settled;
    setReward(
      "+" +
        earned +
        " coins" +
        (missionCoins ? " · " + missionCoins + " from missions" : "") +
        (newStars
          ? " · " + newStars + " new star" + (newStars > 1 ? "s" : "")
          : "") +
        (affordable.length
          ? " · You can now afford " + affordable.join(", ")
          : ""),
    );
    try {
      saveProfile(name, settled.profile);
    } catch {
      setReward("Could not save coins on this device");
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
    const { world, car } = options.profile;
    const local = saveLocalScore({
      username: name,
      score: hud.score,
      level: hud.level,
      world,
    });
    if (!isOnline(name) || !engine.current) {
      setStatus(local ? "Saved on this device" : "Could not save score");
      return;
    }
    try {
      queueRun({
        rules: RULES_VERSION,
        world,
        car,
        seed: options.seed,
        reduce: engine.current.reduce,
        keys: packKeys(recording.current),
      });
    } catch {
      setStatus("Could not save score");
      return;
    }
    void sendRuns().then((result) => setStatus(runStatus[result]));
  }, [finished, name, hud, options, engine, replay]);

  useEffect(() => {
    if (!name) return;
    const audio = engine.current?.audio;
    audio?.setMuted(localStorage.getItem("night-drive-muted") === "true");
    audio?.setMusic(localStorage.getItem("night-drive-music") !== "false");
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

  const toggleMute = () => {
    engine.current?.audio.setMuted(!muted);
    setMuted(!muted);
    localStorage.setItem("night-drive-muted", String(!muted));
  };
  const toggleMusic = () => {
    engine.current?.audio.setMusic(!music);
    setMusic(!music);
    localStorage.setItem("night-drive-music", String(!music));
  };
  const nextGraphics = () => {
    const next = choices[(choices.indexOf(graphics) + 1) % choices.length];
    engine.current?.setGraphics(next);
    setGraphics(next);
    saveGraphics(next);
  };
  const watchReplay = () => {
    if (!options) return;
    setHud(null);
    setOptions({ ...options, replay: recording.current, ghost: [] });
  };
  const share = async () => {
    const text =
      "I reached Level " +
      hud?.level +
      " with " +
      hud?.score.toLocaleString() +
      " points in Wreckwood! " +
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
  };

  return (
    <main className="race">
      <div className="track" ref={containerRef} />
      {name && !finished && !failed && !paused && (
        <>
          <RaceHud
            hud={hud}
            topSpeed={cars[options?.profile.car ?? 0].speed * 60 * 1.45}
            replay={replay}
            muted={muted}
            music={music}
            onMute={toggleMute}
            onMusic={toggleMusic}
            onPause={() => setPaused(true)}
          />
          {!replay && <MobileControls engineRef={engine} />}
        </>
      )}
      {(finished || paused || failed) && (
        <div className="veil">
          <section className="panel">
            {failed ? (
              <>
                <h2>Graphics unavailable</h2>
                <p>
                  This device or browser cannot show the game. Please update
                  your browser or try another device.
                </p>
              </>
            ) : (
              <RaceResults
                hud={hud}
                name={name}
                finished={finished}
                replay={replay}
                best={best}
                bestLevel={options?.profile.bestLevel ?? 0}
                target={target}
                missions={missions}
                reward={reward}
                status={status}
                copied={copied}
                music={music}
                onMusic={toggleMusic}
                graphics={graphics}
                onGraphics={nextGraphics}
                onReplay={watchReplay}
                onShare={share}
              />
            )}
            <button
              key={finished ? "again" : "resume"}
              ref={focusQuietly}
              className="primary"
              onClick={() => {
                if (failed) window.location.reload();
                else if (finished) restart();
                else setPaused(false);
              }}
            >
              {failed ? "Retry" : finished ? "Race again" : "Resume"}
            </button>
            <button className="secondary" onClick={() => router.push("/")}>
              Main menu
            </button>
            {canLeave && (
              <button
                onClick={async () => {
                  if (isOnline(name)) await signOut();
                  clearStoredUsername();
                  router.replace("/");
                }}
              >
                Log out
              </button>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

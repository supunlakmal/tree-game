"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MobileControls } from "@/components/MobileControls";
import { RaceHud } from "@/components/RaceHud";
import { RaceResults } from "@/components/RaceResults";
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
  nextTarget,
  type Hud,
  type Profile,
} from "@/lib/game/arcade";
import type { GameEngineOptions } from "@/lib/game/GameEngine";
import { applyRun, today, type MissionState } from "@/lib/game/missions";
import { saveScore } from "@/lib/scores";
import { supabase } from "@/lib/supabase";

// Enter works right away, without scrolling the score off small screens.
function focusQuietly(button: HTMLButtonElement | null) {
  button?.focus({ preventScroll: true });
}
function ghostKey(name: string, driver: Profile) {
  return "palm-path:" + name.toLowerCase() + ":" + driver.world;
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
    });
    setMusic(localStorage.getItem("night-drive-music") !== "false");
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
    const daily = applyRun(driver.missions, today(), hud);
    const bonus = daily.coins;
    setMissions(daily.state);
    const coins = driver.coins + hud.coins + bonus;
    setBest(hud.score > driver.best);
    setTarget(nextTarget(hud, coins, driver.owned));
    const unlocks = [...cars, ...worlds]
      .filter(
        (item) =>
          !driver.owned.includes(item.name) &&
          item.cost > driver.coins &&
          item.cost <= coins,
      )
      .map((item) => item.name);
    try {
      saveProfile(name, {
        ...driver,
        coins,
        best: Math.max(driver.best, hud.score),
        bestLevel: Math.max(driver.bestLevel, hud.level),
        missions: daily.state,
      });
      setReward(
        "+" +
          (hud.coins + bonus) +
          " coins" +
          (bonus ? " · " + bonus + " from missions" : "") +
          (unlocks.length ? " · You can now afford " + unlocks.join(", ") : ""),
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
                <p>Enable WebGL 2 and hardware acceleration, then try again.</p>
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

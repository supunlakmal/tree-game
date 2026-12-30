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
import { GAME_DURATION_SECONDS } from "@/lib/game/config";
import { saveScore } from "@/lib/scores";
import { supabase } from "@/lib/supabase";

export default function Game() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const [hits, setHits] = useState(0);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("Saving score…");
  const finished = seconds === 0;
  const saved = useRef(false);
  const onError = useCallback(() => setFailed(true), []);
  const engine = useGameEngine({
    containerRef,
    onHit: setHits,
    onTime: setSeconds,
    onError,
    enabled: !!name,
  });
  useEffect(() => {
    const player = getStoredUsername();
    if (!player) {
      router.replace("/");
      return;
    }
    setName(player);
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
    if (!finished || saved.current) return;
    saved.current = true;
    saveScore(name, hits).then((result) =>
      setStatus(
        result.success
          ? supabase
            ? "Score saved"
            : "Saved on this device"
          : "Could not save score",
      ),
    );
  }, [finished, name, hits]);

  useEffect(() => {
    if (name)
      engine.current?.audio.setMuted(
        localStorage.getItem("night-drive-muted") === "true",
      );
  }, [engine, name]);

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

  const time = seconds ?? GAME_DURATION_SECONDS;
  return (
    <main className="race">
      <div className="track" ref={containerRef} />
      {name && !finished && !failed && !paused && (
        <>
          <div className="hud">
            <div className="meter">
              <small>Palms</small>
              <b key={hits}>{hits}</b>
            </div>
            <div className={time <= 15 ? "timer urgent" : "timer"}>
              {Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}
              <i
                style={{
                  transform: "scaleX(" + time / GAME_DURATION_SECONDS + ")",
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
          {hits > 0 && (
            <div className="point" key={hits}>
              +1
            </div>
          )}
          {seconds === null && (
            <div className="hint">
              <span>Press W or ↑ to drive</span>
              <span>Hold ↑ to drive</span>
            </div>
          )}
          <MobileControls engineRef={engine} />
        </>
      )}
      {(finished || paused || failed) && (
        <div className="veil">
          <section className="panel">
            <div className="kicker">{name}</div>
            <h2>
              {failed
                ? "Graphics unavailable"
                : finished
                  ? "Time’s up"
                  : "Paused"}
            </h2>
            <p>
              {failed
                ? "Enable WebGL 2 and hardware acceleration, then try again."
                : hits === 1
                  ? "1 palm smashed"
                  : hits + " palms smashed"}
            </p>
            {finished && <small>{status}</small>}
            <button
              className="primary"
              onClick={() =>
                paused && !failed && !finished
                  ? setPaused(false)
                  : window.location.reload()
              }
            >
              {failed ? "Retry" : finished ? "Play again" : "Resume"}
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

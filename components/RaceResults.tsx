import { useEffect, useState } from "react";
import type { Hud } from "@/lib/game/arcade";
import type { MissionState } from "@/lib/game/missions";
import { Missions } from "./Missions";

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      const t = still ? 1 : Math.min(1, Math.max(0, now - start) / 900);
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(count);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown.toLocaleString();
}

interface RaceResultsProps {
  hud: Hud | null;
  name: string;
  finished: boolean;
  replay: boolean;
  best: boolean;
  bestLevel: number;
  target: string;
  missions: MissionState | null;
  reward: string;
  status: string;
  copied: boolean;
  music: boolean;
  onMusic: () => void;
  onReplay: () => void;
  onShare: () => void;
}

/** Shared body of the pause and end-of-run panels. */
export function RaceResults({
  hud,
  name,
  finished,
  replay,
  best,
  bestLevel,
  target,
  missions,
  reward,
  status,
  copied,
  music,
  onMusic,
  onReplay,
  onShare,
}: RaceResultsProps) {
  const level = hud?.level ?? 1;
  const score = hud?.score ?? 0;
  const record = finished && best && !replay;
  return (
    <>
      {record && (
        <div className="confetti" aria-hidden>
          {Array.from({ length: 36 }, (_, i) => (
            <i key={i} style={{ "--i": i } as React.CSSProperties} />
          ))}
        </div>
      )}
      <div className="kicker">{record ? "New personal best" : name}</div>
      <h2>
        {!finished ? "Paused" : replay ? "Replay complete" : "Time’s up"}
      </h2>
      <div className={record ? "total total--best" : "total"}>
        {finished ? <CountUp value={score} /> : score.toLocaleString()}
        <small>points</small>
      </div>
      <p className="reached">
        {finished ? "Reached Level " : "Level "}
        {level}
        {finished && !replay && level > bestLevel
          ? " · New best level"
          : bestLevel > 0 && " · Best Level " + bestLevel}
      </p>
      {finished && !replay && target && (
        <div className="next-target">{target}</div>
      )}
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
      {!finished && (
        <>
          <div className="rules">
            <p>
              Clear the goal for bonus time and the next level. Time rewards
              shrink as levels rise.
            </p>
            <p>Palms +100 · Gold +1,000 · Drift ×2</p>
            <p>Hit another palm within 4s to chain. Reach 10 for ×5.</p>
            <p>
              Patrol hits cost 4s. Ram them with nitro, shield or blast for
              2,500 pts.
            </p>
            <p>Every fifth level is a boss. Ram it with a power-up active.</p>
            <p>
              Magnet widens your reach. Take a ramp fast and land straight for
              +5s.
            </p>
          </div>
          <button className="secondary" aria-pressed={music} onClick={onMusic}>
            Music: {music ? "On" : "Off"}
          </button>
        </>
      )}
      {finished && !replay && (
        <>
          <strong>{reward}</strong>
          <small>{status}</small>
          {missions && <Missions state={missions} />}
        </>
      )}
      {finished && (
        <div className="result-actions">
          <button className="secondary" onClick={onReplay}>
            Replay
          </button>
          <button className="secondary" onClick={onShare}>
            {copied ? "Copied!" : "Share"}
          </button>
        </div>
      )}
    </>
  );
}

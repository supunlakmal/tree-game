import { useEffect, useState } from "react";
import { STAR_CHAIN, type Hud } from "@/lib/game/arcade";
import type { MissionState } from "@/lib/game/missions";
import type { Graphics } from "@/lib/game/quality";
import { scenes } from "@/lib/game/scenes";
import { Missions } from "./Missions";
import { Stars } from "./Stars";

const graphicsNames: Record<Graphics, string> = {
  auto: "Auto",
  high: "High",
  low: "Low",
};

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
  graphics: Graphics;
  onGraphics: () => void;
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
  graphics,
  onGraphics,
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
          <dt>Trees</dt>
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
      {finished && !!hud?.visits.length && (
        <ul className="visits" aria-label="Worlds cleared">
          {hud.visits.map(({ place, stars }, i) => (
            <li key={i}>
              {scenes[place].place}
              <Stars count={stars} />
            </li>
          ))}
        </ul>
      )}
      {!finished && (
        <>
          <div className="rules">
            <p>
              Each world has three goals. Clear them all and steer to one of
              two portals. The red one is harder and pays more.
            </p>
            <p>
              Trees give time, but the clock holds 60 seconds. Spare time turns
              into points.
            </p>
            <p>Trees +100 · Gold +1,000 · Drift ×2</p>
            <p>Hit another tree within 4s to chain. Reach 10 for ×5.</p>
            <p>
              Patrol hits cost 4s. Ram them with nitro, shield or blast for
              2,500 pts.
            </p>
            <p>Every second world ends with a boss. Ram it with a power-up.</p>
            <p>
              Stars: be fast, chain {STAR_CHAIN} trees, do not crash.
            </p>
            <p>
              Magnet widens your reach. Take a ramp fast and land straight for
              +3s.
            </p>
          </div>
          <button className="secondary" aria-pressed={music} onClick={onMusic}>
            Music: {music ? "On" : "Off"}
          </button>
          <button className="secondary" onClick={onGraphics}>
            Graphics: {graphicsNames[graphics]}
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

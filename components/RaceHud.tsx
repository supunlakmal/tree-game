import type { Hud } from "@/lib/game/arcade";
import { GAME_DURATION_SECONDS } from "@/lib/game/config";
import { Tips } from "./Tips";
import { levelAt } from "@/lib/game/levels";

interface RaceHudProps {
  hud: Hud | null;
  topSpeed: number;
  replay: boolean;
  muted: boolean;
  music: boolean;
  onMute: () => void;
  onMusic: () => void;
  onPause: () => void;
}

export function RaceHud({
  hud,
  topSpeed,
  replay,
  muted,
  music,
  onMute,
  onMusic,
  onPause,
}: RaceHudProps) {
  const time = hud?.time ?? GAME_DURATION_SECONDS;
  const speed = hud?.speed ?? 0;
  const level = hud?.level ?? 1;
  const goal = hud?.goal ?? levelAt(1).goal;
  const progress = hud?.progress ?? 0;
  const boss = goal.kind === "boss";
  return (
    <>
      {!!hud?.storm && (
        <div className="sandstorm" style={{ opacity: hud.storm }} />
      )}
      {time <= 10 && <div className="danger" />}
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
            className="secondary music-toggle"
            aria-label={music ? "Turn music off" : "Turn music on"}
            style={{ opacity: music ? 1 : 0.45 }}
            onClick={onMusic}
          >
            ♪
          </button>
          <button
            className="secondary"
            aria-label={muted ? "Enable sound" : "Mute sound"}
            onClick={onMute}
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
                d={muted ? "m16 9 6 6m0-6-6 6" : "M15 8q4 4 0 8m3-11q7 7 0 14"}
              />
            </svg>
          </button>
          <button className="secondary" aria-label="Pause" onClick={onPause}>
            Ⅱ
          </button>
        </div>
      </div>
      <div className={boss ? "goal goal--boss" : "goal"}>
        <div>
          <small>{boss && "Boss · "}Level {level}</small>
          <b>
            {boss
              ? goal.target - progress + " left"
              : progress + "/" + goal.target}
          </b>
        </div>
        {goal.label}
        <i
          key={level}
          style={{
            transform:
              "scaleX(" +
              (boss ? 1 - progress / goal.target : progress / goal.target) +
              ")",
          }}
        />
      </div>
      {hud?.banner && (
        <div
          className={boss ? "banner banner--boss" : "banner"}
          key={"level" + level} role="status"
        >
          <b>{boss ? "Boss" : "Level " + level}</b>
          +{levelAt(level - 1).bonusSeconds}s · {goal.label}
        </div>
      )}
      {hud && (
        <div className="telemetry">
          <div>
            {replay ? "Replay · " : ""}
            {hud.hits} palms · ◉ {hud.coins}
          </div>
          {hud.chain > 0 && (
            <div className="gauge gauge--chain">
              <b key={hud.multiplier}>×{hud.multiplier}</b>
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
      {hud && !replay && <Tips hud={hud} />}
      {hud?.message && (
        <div className={"point point--" + hud.tone} key={hud.event}>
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
    </>
  );
}

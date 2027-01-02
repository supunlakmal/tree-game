import type { Hud } from "@/lib/game/arcade";
import { GAME_DURATION_SECONDS } from "@/lib/game/config";
import { STAR_CHAIN, isPower } from "@/lib/game/arcade";
import { PowerIcon } from "./PowerIcon";
import { Ticker } from "./Ticker";
import { Tips } from "./Tips";
import { Stars } from "./Stars";
import { STAGES, planWorld, stageOf } from "@/lib/game/levels";
import { scenes } from "@/lib/game/scenes";
import { ruleHints } from "@/lib/game/worldRules";

const first = planWorld(1, { seed: 1, rule: "classic", hard: false })[0];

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
  const goal = hud?.goal ?? first.goal;
  const progress = hud?.progress ?? 0;
  const resting = !!hud?.resting;
  const boss = goal.kind === "boss" && !resting;
  const visit = resting ? hud?.visits.at(-1) : undefined;
  const place = scenes[hud?.place ?? 0];
  const boosting = !!hud?.buffs.some((buff) => buff.name === "Nitro");
  const named = hud?.tone === "pickup" ? hud.message.replace("!", "") : "";
  const picked = isPower(named) ? named : undefined;
  return (
    <>
      {!!hud?.storm && (
        <div className="sandstorm" style={{ opacity: hud.storm }} />
      )}
      {time <= 10 && <div className="danger" />}
      {!!hud && hud.multiplier >= 4 && <div className="heat" />}
      {hud?.tone === "bust" && hud.message && (
        <div className="impact" key={"impact" + hud.event} />
      )}
      <div className="hud">
        <div className="meter">
          <small>Score</small>
          <b>
            <Ticker value={hud?.score ?? 0} />
          </b>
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
          <small>
            {boss && "Boss · "}World {hud?.world ?? 1} · {stageOf(level)}/
            {STAGES}
          </small>
          <b>
            {resting
              ? "Cleared"
              : boss
              ? goal.target - progress + " left"
              : progress + "/" + goal.target}
          </b>
        </div>
        {resting ? "Steer to choose a portal" : goal.label}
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
          {goal.label}
        </div>
      )}
      {hud?.arrival && (
        <div className="arrival" role="status" key={"world" + hud.world}>
          <small>{hud.hard ? "Hard world · points ×1.5" : "Now entering"}</small>
          {place.place}
          <em>{ruleHints[place.rule]}</em>
        </div>
      )}
      {visit && (
        <div className="cleared" role="status">
          <b>{place.place} cleared</b>
          <Stars count={visit.stars} />
          <ul>
            <li className={visit.fast ? "got" : ""}>Fast</li>
            <li className={visit.chain ? "got" : ""}>Chain {STAR_CHAIN}</li>
            <li className={visit.clean ? "got" : ""}>No crash</li>
          </ul>
        </div>
      )}
      {!!hud?.doors.length && (
        <div className="doors">
          {hud.doors.map((door, side) => (
            <div
              key={door.place}
              className={
                (door.chosen ? "chosen" : "") + (door.hard ? " hard" : "")
              }
            >
              <small>
                {side ? "" : "◀ "}
                {door.hard ? "Hard" : "Normal"}
                {side ? " ▶" : ""}
              </small>
              <b>{scenes[door.place].place}</b>
              {door.hard ? "Points ×1.5 · coins ×2" : ruleHints[scenes[door.place].rule]}
            </div>
          ))}
        </div>
      )}
      {hud && (
        <div className="telemetry">
          <div>
            {replay ? "Replay · " : ""}
            {hud.hits} trees · ◉ {hud.coins}
          </div>
          {hud.chain > 0 && (
            <div className="gauge gauge--chain">
              <b key={hud.multiplier}>×{hud.multiplier}</b>
              <span>{hud.chain} chain</span>
              <i style={{ transform: "scaleX(" + hud.chainLeft + ")" }} />
            </div>
          )}
          {hud.cops > 0 && <strong>Patrol ×{hud.cops}</strong>}
        </div>
      )}
      <div className="badges">
        {(["Nitro", "Shield", "Magnet"] as const).map((power) => {
          // Always here, so a badge can also slide out.
          const buff = hud?.buffs.find(({ name }) => name === power);
          return (
            <div
              key={power}
              className={
                "badge power--" +
                power.toLowerCase() +
                (buff ? " badge--on" : "") +
                (buff && buff.seconds <= 2 ? " badge--ending" : "")
              }
              aria-hidden={!buff}
            >
              <svg viewBox="0 0 48 48" aria-hidden>
                <circle cx="24" cy="24" r="21" />
                <circle
                  cx="24"
                  cy="24"
                  r="21"
                  pathLength="100"
                  strokeDasharray={(buff?.left ?? 0) * 100 + " 100"}
                />
              </svg>
              <PowerIcon power={power} />
              <span>
                <small>{power}</small>
                <b>{buff?.seconds ?? 0}s</b>
              </span>
            </div>
          );
        })}
      </div>
      {hud && !replay && <Tips hud={hud} />}
      {hud?.message && !visit && (
        <div
          className={
            "point point--" +
            hud.tone +
            (picked ? " power--" + picked.toLowerCase() : "")
          }
          key={hud.event}
        >
          {picked && <PowerIcon power={picked} />}
          {picked ?? hud.message}
        </div>
      )}
      <div className={boosting ? "speedo speedo--boost" : "speedo"}>
        <svg viewBox="0 0 120 120" aria-hidden>
          <path pathLength="100" d="M26 94a48 48 0 1 1 68 0" />
          <path
            pathLength="100"
            d="M26 94a48 48 0 1 1 68 0"
            strokeDasharray={Math.min(100, (speed / topSpeed) * 100) + " 100"}
          />
          <path
            className="speedo__ticks"
            pathLength="100"
            d="M31.6 88.4a40 40 0 1 1 56.8 0"
          />
          <line
            x1="60"
            y1="16"
            x2="60"
            y2="27"
            style={{
              transform:
                "rotate(" +
                (-135 + 270 * Math.min(1, speed / topSpeed)) +
                "deg)",
            }}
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

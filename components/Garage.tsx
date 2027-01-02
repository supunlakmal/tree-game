"use client";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import {
  buy,
  cars,
  defaultProfile,
  paints,
  profile,
  saveProfile,
  worlds,
  type Item,
  type Profile,
} from "@/lib/game/arcade";
import {
  graphics as choices,
  loadGraphics,
  saveGraphics,
  type Graphics,
} from "@/lib/game/quality";
import { missionState, today, type MissionState } from "@/lib/game/missions";
import { scenes } from "@/lib/game/scenes";
import { ruleHints, worldHints } from "@/lib/game/worldRules";
import { buyOnline, changeDriver, isOnline } from "@/lib/online";
import { Missions } from "./Missions";
import { Stars } from "./Stars";
// Loaded when the garage opens, so the menu itself stays light.
const Showroom = dynamic(() => import("./Showroom"), {
  ssr: false,
  loading: () => <div className="showroom" />,
});
const hex = (color: number) => "#" + color.toString(16).padStart(6, "0");

function Coupe({ model, paint }: { model: number; paint: string }) {
  return (
    <svg className="preview" viewBox="0 0 120 46" aria-hidden>
      <path
        fill={paint}
        d="M4 33V22l5-3 19-2L45 7q3-2 8-2h13q6 0 10 4l11 9 22 4q6 2 6 7v4z"
      />
      <path fill="#0b0e15" d="M35 17 47 9q2-1 6-1h5v9zM61 8h5q4 0 7 3l7 6H61z" />
      <path stroke={model === 1 ? "#0b0e15" : paint} strokeWidth="3" d="M2 14h17" />
      <path stroke={paint} strokeWidth="2" d="m13 14 2 6" />
      {model > 0 && (
        <path stroke="#0b0e15" strokeWidth="2" d="M8 27h100" opacity="0.7" />
      )}
      {model === 2 && <path fill={paint} d="M1 9h9v9H4z" />}
      <path fill="#ff3a24" d="M3 23h4v5H3z" />
      <path fill="#fff1c9" d="M111 24h4v4h-4z" />
      {[28, 91].map((x) => (
        <g key={x}>
          <circle cx={x} cy="33" r="10" fill="#08090d" />
          <circle cx={x} cy="33" r="6" fill="none" stroke="#8b93a1" strokeWidth="1.6" />
        </g>
      ))}
    </svg>
  );
}

export default function Garage({ name }: { name: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [driver, setDriver] = useState(defaultProfile);
  const [note, setNote] = useState("");
  const [graphics, setGraphics] = useState<Graphics>("auto");
  const [open, setOpen] = useState(false);
  // Set on opening, because the page itself is built ahead of time.
  const [missions, setMissions] = useState<MissionState | null>(null);
  function change(patch: Partial<Profile>) {
    const next = { ...driver, ...patch };
    setDriver(next);
    if (!name) return;
    saveProfile(name, next);
    if (isOnline(name)) void changeDriver(name, patch);
  }
  async function choose(key: "car" | "world", i: number, item: Item) {
    if (driver.owned.includes(item.name)) return change({ [key]: i });
    const next = buy(driver, item);
    if (!next) return;
    if (!isOnline(name)) return change({ ...next, [key]: i });
    // Online purchases only count once the server agrees.
    setNote("Buying…");
    setNote((await buyOnline(key, item)) ?? "");
    setDriver(profile(name));
  }
  return (
    <>
      <button
        type="button"
        className="secondary garage-link"
        onClick={() => {
          const saved = profile(name);
          setNote("");
          setGraphics(loadGraphics());
          setDriver(saved);
          setMissions(missionState(saved.missions, today()));
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        Garage &amp; missions
      </button>
      <dialog className="garage" ref={ref} onClose={() => setOpen(false)}>
        <button
          type="button"
          aria-label="Close garage"
          className="close"
          onClick={() => ref.current?.close()}
        >
          ×
        </button>
        <div className="kicker">{name || "Guest preview"}</div>
        <h2>Garage</h2>
        <p>
          <strong>◉ {driver.coins} coins</strong> · Best{" "}
          {driver.best.toLocaleString()} pts
          {driver.bestLevel > 0 && " · Level " + driver.bestLevel}
        </p>
        {open && <Showroom model={driver.car} paint={paints[driver.paint]} />}
        <small>Daily missions</small>
        {missions && <Missions state={missions} />}
        {(["car", "world"] as const).map((key) => (
          <div key={key}>
            <small>{key === "car" ? "Car · top speed" : "World · where you start"}</small>
            <div className="choices">
              {(key === "car" ? cars : worlds).map((item, i) => {
                const owned = driver.owned.includes(item.name);
                const locked = !owned && driver.coins < item.cost;
                return (
                  <button
                    type="button"
                    key={item.name}
                    disabled={locked || !name || note === "Buying…"}
                    aria-pressed={driver[key] === i}
                    onClick={() => choose(key, i, item)}
                  >
                    {"sky" in item ? (
                      <i
                        className="preview"
                        aria-hidden
                        style={{
                          background:
                            "linear-gradient(#0000 76%, " +
                            hex(item.ground) +
                            " 76%), linear-gradient(" +
                            item.sky.join(",") +
                            " 76%)",
                        }}
                      />
                    ) : (
                      <Coupe model={i} paint={paints[driver.paint]} />
                    )}
                    {item.name}{" "}
                    {key === "world" && <em>{worldHints[i]}</em>}
                    <span>
                      {key === "car" &&
                        Math.round(cars[i].speed * 60) + " km/h · "}
                      {owned
                        ? driver[key] === i
                          ? "Selected"
                          : "Owned"
                        : locked
                          ? "◉ " + item.cost + " · need " +
                            (item.cost - driver.coins)
                          : "Buy ◉ " + item.cost}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <small>
          World album · {driver.stars.reduce((sum, n) => sum + n, 0)} of{" "}
          {scenes.length * 3} stars
        </small>
        <ul className="album">
          {scenes.map(({ place, rule, sky, ground }, i) => (
            <li key={place} className={driver.stars[i] ? "" : "unseen"}>
              <i
                aria-hidden
                style={{
                  background:
                    "linear-gradient(#0000 76%, " +
                    hex(ground) +
                    " 76%), linear-gradient(" +
                    sky.join(",") +
                    " 76%)",
                }}
              />
              {place}
              <em>{ruleHints[rule]}</em>
              <Stars count={driver.stars[i] ?? 0} />
            </li>
          ))}
        </ul>
        <small>Paint</small>
        <div className="swatches">
          {paints.map((paint, i) => (
            <button
              type="button"
              key={paint}
              style={{ background: paint }}
              aria-label={["Gunmetal", "Red", "Cyan", "Gold", "Purple"][i]}
              aria-pressed={driver.paint === i}
              disabled={!name}
              onClick={() => change({ paint: i })}
            />
          ))}
        </div>
        <label>
          <input
            type="checkbox"
            disabled={!name}
            checked={driver.ghost}
            onChange={(e) => change({ ghost: e.target.checked })}
          />{" "}
          Race my best ghost
        </label>
        <small>Graphics · Auto fits your device</small>
        <div className="choices">
          {choices.map((choice) => (
            <button
              type="button"
              key={choice}
              aria-pressed={graphics === choice}
              onClick={() => {
                setGraphics(choice);
                saveGraphics(choice);
              }}
            >
              {choice[0].toUpperCase() + choice.slice(1)}
            </button>
          ))}
        </div>
        <p>
          {name
            ? note || "Every finished run earns coins."
            : "Enter a driver name in the menu to customize."}
        </p>
        <button
          type="button"
          className="primary"
          onClick={() => ref.current?.close()}
        >
          Done
        </button>
      </dialog>
    </>
  );
}

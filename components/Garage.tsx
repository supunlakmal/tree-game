"use client";
import { useRef, useState } from "react";
import {
  cars,
  challenge,
  defaultProfile,
  paints,
  profile,
  saveProfile,
  worlds,
  type Profile,
} from "@/lib/game/arcade";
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
  const daily = challenge();
  function change(patch: Partial<Profile>) {
    const next = { ...driver, ...patch };
    setDriver(next);
    if (name) saveProfile(name, next);
  }
  return (
    <>
      <button
        type="button"
        className="secondary garage-link"
        onClick={() => {
          setDriver(profile(name));
          ref.current?.showModal();
        }}
      >
        Garage &amp; challenges
      </button>
      <dialog className="garage" ref={ref}>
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
        <small>Daily challenge</small>
        <p>
          {driver.daily === daily.date
            ? "Completed · 15 bonus coins earned"
            : "Smash " + daily.goal + " palms in one run for 15 bonus coins."}
        </p>
        {(["car", "world"] as const).map((key) => (
          <div key={key}>
            <small>{key === "car" ? "Car · top speed" : "World"}</small>
            <div className="choices">
              {(key === "car" ? cars : worlds).map((item, i) => {
                const locked = driver.coins < item.cost;
                return (
                  <button
                    type="button"
                    key={item.name}
                    disabled={locked || !name}
                    aria-pressed={driver[key] === i}
                    onClick={() => change({ [key]: i })}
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
                    <span>
                      {locked
                        ? "Locked · ◉ " + item.cost
                        : key === "car"
                          ? Math.round(cars[i].speed * 60) + " km/h"
                          : driver.world === i
                            ? "Selected"
                            : "Open"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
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
        <p>
          {name
            ? "Coins unlock rewards automatically on this device."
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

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
                    {item.name}{" "}
                    <span>
                      {locked
                        ? "◉ " + item.cost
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
              aria-label={["Silver", "Red", "Cyan", "Gold", "Purple"][i]}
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

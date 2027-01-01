"use client";

import { useEffect, useState } from "react";
import { worlds } from "@/lib/game/arcade";
import { getCountryFlag } from "@/lib/geo";
import { topScores, type BoardRow } from "@/lib/scores";

const periods = [
  { label: "Today", days: 1 },
  { label: "Week", days: 7 },
  { label: "Month", days: 30 },
  { label: "Season", days: undefined },
];
const medals = ["🥇", "🥈", "🥉"];

export default function Leaderboard() {
  const [period, setPeriod] = useState(0);
  const [world, setWorld] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const query = [period, world, attempt].join();
  const [result, setResult] = useState<{
    query: string;
    rows: BoardRow[] | null;
  }>();

  useEffect(() => {
    let current = true;
    topScores({
      days: periods[period].days,
      world: world < 0 ? undefined : world,
    })
      .catch(() => null)
      .then((rows) => {
        if (current) setResult({ query, rows });
      });
    return () => {
      current = false;
    };
  }, [period, world, query]);

  const loading = result?.query !== query;
  const rows = result?.rows;
  return (
    <div className="leaderboard-container">
      <h2>Leaderboard</h2>
      <div className="leaderboard-tabs">
        {periods.map(({ label }, i) => (
          <button
            key={label}
            aria-pressed={period === i}
            className={
              "leaderboard-tab" + (period === i ? " leaderboard-tab--active" : "")
            }
            onClick={() => setPeriod(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <select
        className="leaderboard-world"
        aria-label="World"
        value={world}
        onChange={(event) => setWorld(Number(event.target.value))}
      >
        <option value={-1}>All worlds</option>
        {worlds.map(({ name }, i) => (
          <option key={name} value={i}>
            {name}
          </option>
        ))}
      </select>
      {loading ? (
        <div className="leaderboard-loading">Loading scores…</div>
      ) : !rows ? (
        <div className="leaderboard-empty">
          <p>Could not load scores.</p>
          <button
            className="secondary"
            onClick={() => setAttempt((count) => count + 1)}
          >
            Try again
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="leaderboard-empty">No scores yet. Set the first one!</div>
      ) : (
        <div className="leaderboard-list">
          {rows.map((row, i) => (
            <div
              key={row.username}
              className="leaderboard-entry"
              style={{ animationDelay: i * 45 + "ms" }}
            >
              <div>{medals[row.place - 1] ?? "#" + row.place}</div>
              <div className="leaderboard-username">
                {row.country && getCountryFlag(row.country) + " "}
                {row.username}
                <small>
                  Level {row.level}
                  {world < 0 && " · " + worlds[row.world].name}
                </small>
              </div>
              <div className="leaderboard-score">
                {row.score.toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

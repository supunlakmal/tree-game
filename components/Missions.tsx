import { missionsFor, type MissionState } from "@/lib/game/missions";

export function Missions({ state }: { state: MissionState }) {
  return (
    <ul className="missions" aria-label="Daily missions">
      {missionsFor(state.date).map((mission, i) => (
        <li key={mission.label} className={state.claimed[i] ? "done" : ""}>
          <span>{mission.label}</span>
          <b>
            {state.claimed[i]
              ? "✓ Done"
              : state.progress[i].toLocaleString() +
                "/" +
                mission.target.toLocaleString() +
                " · ◉ " +
                mission.coins}
          </b>
          <i
            style={{
              transform:
                "scaleX(" + state.progress[i] / mission.target + ")",
            }}
          />
        </li>
      ))}
    </ul>
  );
}

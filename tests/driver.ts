import { Vector3 } from "three";
import { Simulation } from "../lib/game/simulation";
import type { Side } from "../lib/game/trip";

export interface Drive {
  world: number;
  seed: number;
  /** A good driver reacts fast and aims well. A casual one does not. */
  good: boolean;
  /** Which portal to take: the normal one, the hard one, or by chance. */
  doors?: "normal" | "hard" | "any";
  /** Called after every step. */
  watch?: (sim: Simulation) => void;
}
interface Lap {
  level: number;
  kind: string;
  target: number;
  seconds: number;
  /** Left on the clock at the end of the level. */
  time: number;
}

interface Inside {
  palms: { trees: { position: Vector3; userData: { gold: boolean } }[] };
  encounters: {
    patrols: { mesh: { position: Vector3 }; placed: boolean; ready: number }[];
    foes: { mesh: { position: Vector3 }; placed: boolean; left: number }[];
    mines: { mesh: { position: Vector3 }; until: number }[];
  };
  fx: { spots: Vector3[] };
}

/** Plays a whole run by itself, to measure how hard the levels are. */
export function drive({ world, seed, good, doors = "any", watch }: Drive) {
  const car = good ? 1 : 0;
  const sim = new Simulation({ world, car, seed, reduce: false });
  const inside = sim as unknown as Inside;
  const { round, keyState } = sim;
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const v = new Vector3();
  /** Direction and distance of a place, as seen from the car. */
  const see = (place: Vector3) => {
    v.copy(place).applyQuaternion(sim.planet.quaternion);
    let turn = (Math.atan2(-v.y, v.x) - sim.car.angle) % (2 * Math.PI);
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    return { turn, distance: v.z > 0 ? Math.hypot(v.x, v.y) : Infinity };
  };
  const laps: Lap[] = [];
  let { level } = round;
  let resting = false;
  let since = 0;
  let aim: Vector3 | undefined;
  let slip = 0;
  let wanted: Side | undefined;
  keyState[38] = true;
  while (round.time > 0 && sim.inputs.length < 20 * 3600) {
    if (sim.inputs.length % (good ? 8 : 24) === 0) {
      const { kind } = round.rules.goal;
      const { driver, tokens } = sim.encounters;
      const fight = kind === "boss" || kind === "wreck";
      const options: [Vector3, number][] = [];
      for (const { position, userData } of inside.palms.trees)
        if (position.distanceToSquared(driver) < 420 ** 2)
          options.push([
            position,
            userData.gold ? (kind === "gold" ? 0.15 : 0.5) : 1,
          ]);
      for (const token of tokens) {
        if (!token.placed || round.elapsed < token.ready) continue;
        const arms = token.kind !== "Magnet" && token.kind !== "Ramp";
        if (fight && arms && !round.protected)
          options.push([token.mesh.position, 0.1]);
        else if (kind === "jump" && token.kind === "Ramp")
          options.push([token.mesh.position, 0.1]);
        else if (good) options.push([token.mesh.position, 0.6]);
      }
      if (round.protected) {
        for (const foe of inside.encounters.foes)
          if (foe.placed && foe.left > 0) options.push([foe.mesh.position, 0.08]);
        for (const cop of inside.encounters.patrols)
          if (cop.placed && round.elapsed >= cop.ready)
            options.push([cop.mesh.position, kind === "wreck" ? 0.08 : 0.5]);
      }
      if (
        (round.rule === "pads" && kind === "pads") ||
        (round.rule === "bounce" && kind === "jump")
      )
        for (const spot of inside.fx.spots)
          if (spot.distanceToSquared(driver) < 420 ** 2)
            options.push([spot, 0.12]);
      let best = Infinity;
      aim = undefined;
      for (const [place, weight] of options) {
        const { turn, distance } = see(place);
        const bend = Math.abs(turn);
        // Out of view, or inside the turning circle.
        if (bend > 1.4 || 200 * Math.sin(bend) > distance + 16) continue;
        const cost = (distance + 160 * bend) * weight;
        if (cost < best) [best, aim] = [cost, place];
      }
      slip = (random() - 0.5) * (good ? 0.04 : 0.22);
    }
    let turn = aim ? see(aim).turn + slip : 0.3;
    if (sim.gate) {
      wanted ??= (
        doors === "any"
          ? Math.floor(random() * 2)
          : sim.trip.doors.findIndex(({ hard }) => hard === (doors === "hard"))
      ) as Side;
      turn = sim.gate.headingOf(wanted) - sim.car.angle;
    } else wanted = undefined;
    keyState[39] = turn > 0.03;
    keyState[37] = turn < -0.03;
    const goal = round.rules.goal;
    sim.step();
    watch?.(sim);
    round.cues.length = 0;
    if (round.level !== level || (round.resting && !resting)) {
      if (!resting || round.level === level)
        laps.push({
          level,
          kind: goal.kind,
          target: goal.target,
          seconds: round.elapsed - since,
          time: round.time,
        });
      level = round.level;
      since = round.elapsed;
    }
    resting = round.resting;
  }
  return { sim, round, laps };
}

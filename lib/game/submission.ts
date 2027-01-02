import { cars, worlds } from "./arcade";
import { RULES_VERSION, STEP, Simulation } from "./simulation";
import { MAX_SEED } from "./trip";

export interface Submission {
  rules: number;
  world: number;
  car: number;
  seed: number;
  reduce: boolean;
  /** Key presses as pairs: mask, number of steps, mask, number of steps… */
  keys: number[];
}

// Twenty minutes, about twice as long as a near-perfect run.
const MAX_STEPS = 20 * 60 * 60;

export function packKeys(inputs: number[]) {
  const keys: number[] = [];
  for (const mask of inputs) {
    if (keys.length && keys[keys.length - 2] === mask) keys[keys.length - 1]++;
    else keys.push(mask, 1);
  }
  return keys;
}

export function unpackKeys(keys: unknown): number[] | null {
  if (!Array.isArray(keys) || keys.length % 2) return null;
  const inputs: number[] = [];
  for (let i = 0; i < keys.length; i += 2) {
    const [mask, count] = [keys[i], keys[i + 1]];
    if (!Number.isInteger(mask) || mask < 0 || mask > 255) return null;
    if (!Number.isInteger(count) || count < 1) return null;
    if (inputs.length + count > MAX_STEPS) return null;
    for (let n = 0; n < count; n++) inputs.push(mask);
  }
  return inputs.length ? inputs : null;
}

export function parseSubmission(body: unknown) {
  const { rules, world, car, seed, reduce, keys } = (body ?? {}) as Submission;
  const inputs = unpackKeys(keys);
  if (!inputs || !worlds[world] || !cars[car] || typeof reduce !== "boolean")
    return null;
  if (!Number.isInteger(seed) || seed < 1 || seed > MAX_SEED) return null;
  return { rules, world, car, seed, reduce, inputs };
}

/** Plays the run again. Null when it did not end exactly where it should. */
export function replayRun(run: {
  world: number;
  car: number;
  seed: number;
  reduce: boolean;
  inputs: number[];
}) {
  const sim = new Simulation({ ...run, replay: run.inputs });
  const { round } = sim;
  while (round.time > 0 && sim.inputs.length < run.inputs.length) {
    sim.step();
    round.cues.length = 0;
  }
  if (round.time > 0 || sim.inputs.length !== run.inputs.length) return null;
  return { ...round.hud(), seconds: sim.inputs.length * STEP };
}

export { RULES_VERSION };

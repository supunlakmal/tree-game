import * as THREE from "three";
import { Round, cars, paints } from "./arcade";
import { Car } from "./car";
import { COLLISION_THRESHOLD } from "./config";
import type { DustParticleSystem } from "./dustParticleSystem";
import { Encounters } from "./encounters";
import { PalmField } from "./environment";
import { WorldFx } from "./worldFx";
import { settled } from "./settled";
import { ICE, MOON } from "./worldRules";

export const controls = [37, 38, 39, 40, 65, 68, 83, 87];
export const STEP = 1 / 60;

/** Increase when a change to the rules alters the result of a run. */
export const RULES_VERSION = 1;

export interface SimulationOptions {
  world: number;
  car: number;
  paint?: number;
  ghost?: number[];
  /** Recorded key masks, one per step. */
  replay?: number[];
  /** Reduced motion turns off slow motion, which changes the timing. */
  reduce: boolean;
  camera?: THREE.PerspectiveCamera;
  dust?: DustParticleSystem;
}

/**
 * Everything that decides the result of a run, with no drawing. The browser
 * plays it live and the server replays it to check a score.
 */
export class Simulation {
  readonly planet = new THREE.Group();
  readonly keyState: Record<number, boolean> = {};
  readonly inputs: number[] = [];
  readonly round = new Round();
  readonly palms: PalmField;
  readonly encounters: Encounters;
  readonly fx: WorldFx;
  readonly car: Car;
  windTime = 0;
  private slow = 0;
  private readonly camera: THREE.PerspectiveCamera;

  constructor(private readonly options: SimulationOptions) {
    const { world, car, paint = 0, ghost = [], dust } = options;
    this.camera = options.camera ?? new THREE.PerspectiveCamera();
    this.palms = new PalmField(world);
    this.fx = new WorldFx(world, this.palms.positions);
    this.encounters = new Encounters(world === MOON, ghost);
    this.planet.add(this.palms, this.encounters, this.fx);
    this.car = new Car({
      model: car,
      paint: paints[paint],
      camera: this.camera,
      planetGroup: this.planet,
      keyState: this.keyState,
      worldUp: new THREE.Vector3(0, 0, 1),
      dustEmitter: dust,
    });
    this.car.maxSpeed = cars[car].speed;
    this.car.ice = world === ICE;
  }

  /** Advance one sixtieth of a second. */
  step() {
    const result = this.advance();
    this.settle();
    return result;
  }

  /**
   * Browsers may disagree in the last digit of sin or exp. Rounding the state
   * every step stops those differences from growing, so a replay on another
   * machine gives the same score.
   */
  private settle() {
    const { quaternion } = this.planet;
    quaternion.normalize();
    quaternion.set(
      settled(quaternion.x),
      settled(quaternion.y),
      settled(quaternion.z),
      settled(quaternion.w),
    );
    this.car.settle();
    this.encounters.settle();
  }

  private advance() {
    const { replay, reduce } = this.options;
    let mask = 0;
    for (let i = 0; i < controls.length; i++) {
      if (replay)
        this.keyState[controls[i]] = !!(replay[this.inputs.length] & (1 << i));
      if (this.keyState[controls[i]]) mask |= 1 << i;
    }
    this.inputs.push(mask);
    const r = this.round;
    const result = { hits: 0, collision: false };
    r.tick(STEP);
    if (!r.time) return result;
    const dt = r.elapsed < this.slow ? STEP * 0.42 : STEP;
    this.car.boost = r.nitro > r.elapsed || r.surgeUntil > r.elapsed;
    this.car.update(dt);
    this.fx.update(this.planet, this.car, r);
    this.windTime += dt;
    result.collision = this.encounters.update(
      this.planet,
      this.camera,
      this.car,
      r,
      dt,
    );
    if (!r.time) return result;
    const radius =
      r.blast > r.elapsed
        ? 110
        : r.magnet > r.elapsed
          ? 34
          : COLLISION_THRESHOLD;
    const hits = this.palms.collide(this.planet, this.windTime, radius);
    result.hits = hits;
    if (hits) {
      r.smash(hits, this.palms.gold, this.car.drifting);
      this.encounters.burst(r.elapsed, this.palms.gold ? "gold" : "palm");
    }
    if (
      (hits || result.collision) &&
      !reduce &&
      (this.palms.gold || hits >= 3 || !hits)
    )
      this.slow = r.elapsed + 0.19;
    return result;
  }

  /** Keep the scene alive before the run starts. */
  idle(frame: number) {
    this.windTime += frame;
    this.encounters.update(this.planet, this.camera, this.car, this.round, 0);
  }
}

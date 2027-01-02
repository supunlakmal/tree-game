import * as THREE from "three";
import type { Round } from "./arcade";
import { paintTexture } from "./texture";
import type { Car } from "./car";
import { PLANET_RADIUS } from "./config";
import {
  SPOT_RADIUS,
  STORM,
  spotsFor,
  stormAt,
  windAt,
  type Rule,
} from "./worldRules";

const up = new THREE.Vector3(0, 0, 1);

type Spot = "pads" | "lava" | "mud" | "bounce";
const kinds: Spot[] = ["pads", "lava", "mud", "bounce"];
const spotOf = (rule: Rule) => kinds.find((kind) => kind === rule);

function rings(c: CanvasRenderingContext2D, list: [string, number, number][]) {
  for (const [color, width, radius] of list) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.arc(64, 64, radius, 0, Math.PI * 2);
    c.stroke();
  }
}

function pool(c: CanvasRenderingContext2D, stops: [number, string][]) {
  const glow = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  for (const [at, color] of stops) glow.addColorStop(at, color);
  c.fillStyle = glow;
  c.fillRect(0, 0, 128, 128);
}

const painters: Record<Spot, (c: CanvasRenderingContext2D) => void> = {
  pads: (c) =>
    rings(c, [
      ["#36f2ff", 7, 57],
      ["#ff6bea", 10, 18],
      ["#ff6bea", 10, 37],
    ]),
  // Dark crust with a bright rim, so the edge reads from far away.
  lava: (c) =>
    pool(c, [
      [0, "#ff7a1c"],
      [0.55, "#b3200a"],
      [0.8, "#ff5a12"],
      [0.92, "#ffd24a"],
      [1, "#ffd24a00"],
    ]),
  mud: (c) => {
    pool(c, [
      [0, "#1c1710"],
      [0.6, "#2b2416"],
      [0.82, "#5d6a2c"],
      [0.92, "#d6ee62"],
      [1, "#d6ee6200"],
    ]);
    c.fillStyle = "#8a9a4466";
    for (const [x, y, r] of [
      [44, 50, 7],
      [80, 42, 5],
      [72, 82, 9],
      [40, 84, 4],
    ]) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  },
  bounce: (c) => {
    pool(c, [
      [0, "#ffffff"],
      [0.3, "#ff8ccb"],
      [0.88, "#f0187f"],
      [0.97, "#ffffff"],
      [1, "#ffffff00"],
    ]);
    rings(c, [["#ffffff", 7, 34]]);
  },
};

/** Pads, pools and wind: what makes each place drive differently. */
export class WorldFx extends THREE.Group {
  /** 0 to 1, for the sand in the air. */
  storm = 0;
  private rule: Rule = "classic";
  private spots: THREE.Vector3[];
  private driver = new THREE.Vector3();
  private inverse = new THREE.Quaternion();
  private readyAt = 0;
  private phase = 0;
  private readonly mesh: THREE.InstancedMesh<
    THREE.CircleGeometry,
    THREE.MeshBasicMaterial
  >;
  private readonly maps: Record<Spot, THREE.Texture | null>;

  constructor(trees: THREE.Vector3[]) {
    super();
    this.spots = spotsFor(trees).map(
      ({ x, y, z }) => new THREE.Vector3(x, y, z),
    );
    this.maps = Object.fromEntries(
      kinds.map((kind) => {
        const map = paintTexture(128, 128, painters[kind]) ?? null;
        if (map) map.colorSpace = THREE.SRGBColorSpace;
        return [kind, map];
      }),
    ) as Record<Spot, THREE.Texture | null>;
    this.mesh = new THREE.InstancedMesh(
      new THREE.CircleGeometry(SPOT_RADIUS, 32),
      new THREE.MeshBasicMaterial({
        map: this.maps.pads,
        transparent: true,
        depthWrite: false,
      }),
      this.spots.length,
    );
    this.mesh.frustumCulled = false;
    const part = new THREE.Object3D();
    this.spots.forEach((spot, i) => {
      part.quaternion.setFromUnitVectors(
        up,
        this.driver.copy(spot).normalize(),
      );
      part.position.copy(spot).setLength(PLANET_RADIUS + 0.6);
      part.updateMatrix();
      this.mesh.setMatrixAt(i, part.matrix);
    });
    this.add(this.mesh);
  }

  /** How the ground looks for a rule. A portal shows another one. */
  show(rule: Rule) {
    const spot = spotOf(rule);
    this.mesh.visible = !!spot;
    if (!spot) return;
    this.mesh.material.map = this.maps[spot];
    this.mesh.material.color.setScalar(
      spot === "mud" ? 1.2 : spot === "bounce" ? 1.1 : 1.7,
    );
  }

  /** The car arrived in a place with this rule. */
  enter(rule: Rule, round: Round) {
    this.rule = rule;
    this.phase = 0;
    this.readyAt = round.elapsed + 1;
  }

  /** True when the car was thrown into the air. */
  update(planet: THREE.Group, car: Car, round: Round) {
    const { rule } = this;
    const time = round.elapsed - round.worldStart;
    const since =
      round.weather === undefined
        ? undefined
        : round.weather - round.worldStart;
    car.wind = round.resting ? 0 : windAt(rule, time, since);
    this.storm = round.resting ? 0 : stormAt(rule, time, since);
    if (rule === "storm") {
      const phase = time % STORM.every;
      if (this.phase < STORM.warn && phase >= STORM.warn && !round.resting)
        round.warnStorm();
      this.phase = phase;
    }
    const spot = spotOf(rule);
    if (!spot || round.elapsed < this.readyAt || car.jumpHeight > 3)
      return false;
    this.driver
      .copy(up)
      .multiplyScalar(PLANET_RADIUS)
      .applyQuaternion(this.inverse.copy(planet.quaternion).invert());
    const reach = (SPOT_RADIUS + 2) ** 2;
    if (!this.spots.some((s) => s.distanceToSquared(this.driver) < reach))
      return false;
    this.readyAt = round.elapsed + 2;
    if (spot === "pads") round.surge();
    if (spot === "lava" && round.burn()) car.speed *= 0.55;
    if (spot === "mud" && round.splash()) car.speed *= 0.5;
    return spot === "bounce";
  }

  dispose() {
    for (const kind of kinds) this.maps[kind]?.dispose();
  }
}

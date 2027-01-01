import * as THREE from "three";
import type { Round } from "./arcade";
import type { Car } from "./car";
import { PLANET_RADIUS } from "./config";
import {
  DESERT,
  LAVA,
  SPOT_RADIUS,
  STORM,
  spotsFor,
  windAt,
} from "./worldRules";

const up = new THREE.Vector3(0, 0, 1);

function spotTexture(lava: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  if (lava) {
    // Dark crust with a bright rim, so the edge reads from far away.
    const glow = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    glow.addColorStop(0, "#ff7a1c");
    glow.addColorStop(0.55, "#b3200a");
    glow.addColorStop(0.8, "#ff5a12");
    glow.addColorStop(0.92, "#ffd24a");
    glow.addColorStop(1, "#ffd24a00");
    c.fillStyle = glow;
    c.fillRect(0, 0, 128, 128);
  } else {
    c.strokeStyle = "#36f2ff";
    c.lineWidth = 7;
    c.beginPath();
    c.arc(64, 64, 57, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = "#ff6bea";
    c.lineWidth = 10;
    for (const r of [18, 37]) {
      c.beginPath();
      c.arc(64, 64, r, 0, Math.PI * 2);
      c.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Boost pads, lava and wind: what makes each world drive differently. */
export class WorldFx extends THREE.Group {
  private spots: THREE.Vector3[];
  private driver = new THREE.Vector3();
  private inverse = new THREE.Quaternion();
  private readyAt = 0;
  private phase = 0;

  constructor(
    private world: number,
    palms: THREE.Vector3[],
  ) {
    super();
    this.spots = spotsFor(world, palms).map(
      ({ x, y, z }) => new THREE.Vector3(x, y, z),
    );
    if (!this.spots.length) return;
    const mesh = new THREE.InstancedMesh(
      new THREE.CircleGeometry(SPOT_RADIUS, 32),
      new THREE.MeshBasicMaterial({
        map: spotTexture(world === LAVA),
        color: new THREE.Color().setScalar(1.7),
        transparent: true,
        depthWrite: false,
      }),
      this.spots.length,
    );
    mesh.frustumCulled = false;
    const part = new THREE.Object3D();
    this.spots.forEach((spot, i) => {
      part.quaternion.setFromUnitVectors(
        up,
        this.driver.copy(spot).normalize(),
      );
      part.position.copy(spot).setLength(PLANET_RADIUS + 0.6);
      part.updateMatrix();
      mesh.setMatrixAt(i, part.matrix);
    });
    this.add(mesh);
  }

  update(planet: THREE.Group, car: Car, round: Round) {
    car.wind = windAt(this.world, round.elapsed);
    if (this.world === DESERT) {
      const phase = round.elapsed % STORM.every;
      if (this.phase < STORM.warn && phase >= STORM.warn) round.warnStorm();
      this.phase = phase;
    }
    if (round.elapsed < this.readyAt || car.jumpHeight > 3) return;
    this.driver
      .copy(up)
      .multiplyScalar(PLANET_RADIUS)
      .applyQuaternion(this.inverse.copy(planet.quaternion).invert());
    const reach = (SPOT_RADIUS + 2) ** 2;
    if (!this.spots.some((s) => s.distanceToSquared(this.driver) < reach))
      return;
    this.readyAt = round.elapsed + 2;
    if (this.world !== LAVA) round.surge();
    else if (round.burn()) car.speed *= 0.55;
  }
}

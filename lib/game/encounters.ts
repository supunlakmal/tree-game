import * as THREE from "three";
import { Round, powers, Power } from "./arcade";
import { PLANET_RADIUS as R } from "./config";
import { BOSS, PATROL_SPEED_STEP } from "./levels";
import { settled } from "./settled";
import { paintTexture } from "./texture";
import type { Car } from "./car";
import { createCoupe, createWheel } from "./coupe";

const up = new THREE.Vector3(0, 0, 1);
const colors = [0x28ecff, 0xf86aff, 0x50ffaa, 0xff5535, 0xffbc27];

function pickup(index: number) {
  const color = "#" + colors[index].toString(16);
  const map = paintTexture(128, 128, (c) => {
  c.fillStyle = "#070d21";
  c.strokeStyle = color;
  c.lineWidth = 9;
  c.beginPath();
  c.arc(64, 64, 58, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = color;
  c.textAlign = "center";
  c.font = "bold 69px Arial";
  c.fillText(["»", "∩", "⬟", "✹", "↑"][index], 64, 71);
  c.font = "bold 21px Arial";
  c.fillText(powers[index].toUpperCase(), 64, 97);
  });
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(17, 17),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
}

function patrol(paint = 0x0b0e14) {
  const { group, lamps } = createCoupe({ paint, police: true });
  lamps.color.setScalar(2.2);
  for (const side of [-1, 1]) {
    for (const x of [-7, 7]) {
      const wheel = createWheel(side);
      wheel.position.set(x, side * 5.05, -1.35);
      group.add(wheel);
    }
    const flasher = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 3, 0.9),
      new THREE.MeshBasicMaterial({
        color:
          side < 0
            ? new THREE.Color(9, 0.35, 0.5)
            : new THREE.Color(0.4, 1.6, 9),
      }),
    );
    flasher.position.set(-1, side * 1.7, 5.95);
    flasher.name = side < 0 ? "red" : "blue";
    group.add(flasher);
  }
  return group;
}

function phantom() {
  const { group } = createCoupe({ paint: 0x69ecff });
  const material = new THREE.MeshBasicMaterial({
    color: 0x69ecff,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  group.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    part.material.map?.dispose();
    part.material.dispose();
    part.material = material;
    part.castShadow = false;
  });
  return group;
}

export class Encounters extends THREE.Group {
  private driver = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private side = new THREE.Vector3();
  private patrolSide = new THREE.Vector3();
  private inverse = new THREE.Quaternion();
  private normal = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private basis = new THREE.Matrix4();
  private tokens = powers.map((kind, index) => ({
    kind,
    mesh: pickup(index),
    ready: 0,
    placed: false,
  }));
  private patrols = Array.from({ length: 3 }, () => ({
    mesh: patrol(),
    ready: 0,
    placed: false,
  }));
  private boss = patrol(0xb3120a);
  private bossPlaced = false;
  private fighting = false;
  private charging = false;
  private target = new THREE.Vector3();
  private jumpStart = -10;
  private jumpHeading = 0;
  private sequence = 0;
  private ghost = phantom();
  private ghostPose = new THREE.Quaternion();
  private nextPose = new THREE.Quaternion();
  private lastSample = -1;
  readonly path: number[] = [];
  private chips = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.9, 0.2) }),
    48,
  );
  private fragment = new THREE.Object3D();
  /** Distance to the closest patrol, for the siren. */
  nearest = Infinity;
  private burstSize = 1;
  private burstAt = -1;
  private burstCenter = new THREE.Vector3();

  constructor(
    private moon: boolean,
    private previous: number[],
  ) {
    super();
    for (const item of [...this.tokens, ...this.patrols]) {
      item.mesh.visible = false;
      this.add(item.mesh);
    }
    this.boss.scale.setScalar(1.55);
    this.boss.visible = false;
    this.add(this.ghost, this.chips, this.boss);
    this.ghost.visible = false;
    this.chips.count = 0;
    this.chips.frustumCulled = false;
  }

  settle() {
    this.jumpHeading = settled(this.jumpHeading);
    for (const { mesh } of [...this.tokens, ...this.patrols, { mesh: this.boss }])
      mesh.position.set(
        settled(mesh.position.x, 2 ** 13),
        settled(mesh.position.y, 2 ** 13),
        settled(mesh.position.z, 2 ** 13),
      );
  }

  burst(time: number, kind: "palm" | "gold" | "crash" | "wreck") {
    this.burstSize = { palm: 1, gold: 1.35, crash: 1.2, wreck: 2 }[kind];
    if (kind === "gold") this.chips.material.color.setRGB(5, 2.8, 0.3);
    else if (kind === "wreck") this.chips.material.color.setRGB(1, 2.6, 6);
    else this.chips.material.color.setRGB(3.2, 0.9, 0.2);
    this.burstAt = time;
    this.burstCenter.copy(this.driver);
  }

  private scatter(time: number) {
    const t = time - this.burstAt;
    this.chips.count = t < 0.35 ? 48 : 0;
    if (!this.chips.count) return;
    const part = this.fragment;
    for (let i = 0; i < this.chips.count; i++) {
      const angle = i * 2.4;
      part.position
        .copy(this.burstCenter)
        .addScaledVector(this.side, Math.cos(angle) * t * 60 * this.burstSize)
        .addScaledVector(this.ahead, Math.sin(angle) * t * 45 * this.burstSize);
      part.position.setLength(R + 3 + t * (40 + (i % 7) * 10) - 145 * t * t);
      part.rotation.set(angle, t * i, t * 11);
      part.scale.set(0.16, 0.2, 1.5).multiplyScalar(
        this.burstSize * Math.max(0, 1 - t / 0.35),
      );
      part.updateMatrix();
      this.chips.setMatrixAt(i, part.matrix);
    }
    this.chips.instanceMatrix.needsUpdate = true;
  }

  private place(mesh: THREE.Object3D, distance: number, lateral: number) {
    mesh.position
      .copy(this.driver)
      .addScaledVector(this.ahead, distance)
      .addScaledVector(this.side, lateral)
      .setLength(R);
    mesh.visible = true;
  }

  private collect(kind: Power, car: Car, round: Round) {
    round.pickup(kind);
    if (kind === "Ramp") {
      this.jumpHeading = car.angle;
      this.jumpStart = round.elapsed;
    }
  }

  private trail(round: Round, car: Car) {
    const sample = round.elapsed * 10;
    const frame = Math.floor(sample);
    if (this.lastSample !== frame && frame < 3600) {
      this.lastSample = frame;
      this.path.push(
        ...this.driver.toArray(),
        ...this.ghostPose.copy(this.inverse).multiply(car.quaternion).toArray(),
        car.jumpHeight,
      );
    }
    const i = frame * 8;
    if (i + 15 >= this.previous.length) {
      this.ghost.visible = false;
      return;
    }
    const t = sample - frame;
    this.ghost.position
      .fromArray(this.previous, i)
      .lerp(this.normal.fromArray(this.previous, i + 8), t)
      .setLength(R + 4 + this.previous[i + 7]);
    this.ghost.quaternion
      .fromArray(this.previous, i + 3)
      .normalize()
      .slerp(this.nextPose.fromArray(this.previous, i + 11).normalize(), t);
    this.ghost.visible =
      this.ghost.position.distanceToSquared(this.driver) > 24 ** 2;
  }

  /** Face the player, move by step and return the distance left. */
  private chase(
    mesh: THREE.Object3D,
    step: number,
    time: number,
    height: number,
    target = this.driver,
  ) {
    this.normal.copy(mesh.position).normalize();
    this.direction
      .subVectors(target, mesh.position)
      .projectOnPlane(this.normal);
    // Never step past the target, which would make the car flip around.
    const distance = this.direction.length();
    this.direction.normalize();
    this.patrolSide.crossVectors(this.normal, this.direction);
    mesh.quaternion.setFromRotationMatrix(
      this.basis.makeBasis(this.direction, this.patrolSide, this.normal),
    );
    mesh.position
      .addScaledVector(this.direction, Math.min(step, distance))
      .setLength(height);
    const gap = mesh.position.distanceTo(this.driver);
    this.nearest = Math.min(this.nearest, gap);
    const flash = Math.floor(time * 6) % 2 === 0;
    mesh.getObjectByName("red")!.visible = flash;
    mesh.getObjectByName("blue")!.visible = !flash;
    return gap;
  }

  private updateBoss(car: Car, round: Round, dt: number) {
    if (round.rules.goal.kind !== "boss") {
      this.boss.visible = this.bossPlaced = false;
      return false;
    }
    const wait = round.bossSafe - round.elapsed;
    const armed = round.protected;
    const charge = armed && wait <= 0;
    if (
      !this.bossPlaced ||
      this.boss.position.distanceToSquared(this.driver) > 420 ** 2 ||
      (charge && !this.charging)
    ) {
      this.place(this.boss, 240, 50 * Math.sin(++this.sequence * 2.4));
      this.bossPlaced = true;
    }
    this.charging = charge;
    // It leads the way in plain sight, and turns to charge once the player
    // has a power-up. After a hit it is thrown clear first.
    let speed: number = BOSS.speed;
    this.target.copy(this.driver);
    if (wait > BOSS.safe - 0.9) speed *= -1.6;
    else if (!charge) {
      speed = BOSS.leadSpeed;
      this.target
        .addScaledVector(this.ahead, 190)
        .addScaledVector(this.side, 60 * Math.sin(round.elapsed * 0.8));
    }
    const gap = this.chase(
      this.boss,
      dt * speed,
      round.elapsed,
      R + 6,
      this.target,
    );
    this.boss.visible = wait <= 0 || Math.floor(round.elapsed * 10) % 2 === 0;
    const reach = round.blast > round.elapsed ? 105 : 25;
    if (!dt || wait > 0 || gap > reach || car.jumpHeight > 12) return false;
    const won = round.strikeBoss();
    if (!won) car.speed *= 0.45;
    this.burst(round.elapsed, won ? "wreck" : "crash");
    return true;
  }

  update(
    planet: THREE.Group,
    camera: THREE.Camera,
    car: Car,
    round: Round,
    dt: number,
  ) {
    this.inverse.copy(planet.quaternion).invert();
    this.driver.copy(up).applyQuaternion(this.inverse).multiplyScalar(R);
    this.ahead
      .set(1, 0, 0)
      .applyQuaternion(car.quaternion)
      .applyQuaternion(this.inverse);
    this.side.crossVectors(this.driver, this.ahead).normalize();
    this.scatter(round.elapsed);
    if (dt > 0) this.trail(round, car);
    const boss = round.rules.goal.kind === "boss";
    if (boss !== this.fighting) {
      // Bring power-ups close when a fight starts, and spread them out after.
      this.fighting = boss;
      for (const token of this.tokens) {
        token.mesh.visible = token.placed = false;
        token.ready = Math.max(token.ready, 0.01);
      }
    }
    for (const [i, token] of this.tokens.entries()) {
      const { mesh, kind } = token;
      if (round.elapsed < token.ready) continue;
      // Only power-ups that can hurt the boss appear during a fight.
      if (boss && (kind === "Magnet" || kind === "Ramp")) continue;
      if (
        !token.placed ||
        mesh.position.distanceToSquared(this.driver) > (boss ? 230 : 420) ** 2
      ) {
        const first = !token.placed && !token.ready;
        this.place(
          mesh,
          first
            ? [167, 315, 198, 315, 370][i]
            : (boss ? 170 : 290) + 40 * Math.sin(this.sequence),
          first
            ? [0, 58, -70, -70, 0][i]
            : (boss ? 38 : 105) * Math.sin(++this.sequence * 2.4),
        );
        token.placed = true;
      }
      mesh.quaternion.copy(this.inverse).multiply(camera.quaternion);
      mesh.position.setLength(R + 11 + 1.6 * Math.sin(round.elapsed * 3 + i));
      const reach = round.magnet > round.elapsed ? 52 : 20;
      if (dt && mesh.position.distanceToSquared(this.driver) < reach ** 2) {
        this.collect(kind, car, round);
        mesh.visible = false;
        // Goals that need a power-up should not stall waiting for one.
        const { kind: goal } = round.rules.goal;
        token.ready =
          round.elapsed + (goal === "boss" || goal === "wreck" ? 3 : 6);
        token.placed = false;
      }
    }
    const jump = (round.elapsed - this.jumpStart) / (this.moon ? 1.65 : 0.85);
    if (jump < 1)
      car.jumpHeight = 4 * jump * (1 - jump) * (this.moon ? 42 : 24);
    else if (car.jumpHeight > 0) {
      car.jumpHeight = 0;
      if (Math.abs(this.jumpHeading - car.angle) < 0.28 && car.speed > 2)
        // On the moon the distance flown scores, in palm lengths of 20 units.
        round.land(
          this.moon ? 100 * Math.round((car.speed * 60 * 1.65) / 20) : 0,
        );
    }
    round.cops = 0;
    this.nearest = Infinity;
    let collision = this.updateBoss(car, round, dt);
    for (const [i, cop] of this.patrols.entries()) {
      const mesh = cop.mesh;
      if (i >= round.rules.patrols) {
        mesh.visible = cop.placed = false;
        continue;
      }
      if (round.elapsed < cop.ready) continue;
      if (
        !cop.placed ||
        mesh.position.distanceToSquared(this.driver) > 390 ** 2
      ) {
        this.place(mesh, 230 + i * 42, (i === 1 ? -1 : 1) * (65 + i * 18));
        cop.placed = true;
      }
      round.cops++;
      const gap = this.chase(
        mesh,
        dt * (round.rules.patrolSpeed + PATROL_SPEED_STEP * i),
        round.elapsed,
        R + 4,
      );
      if (
        gap < (round.blast > round.elapsed ? 105 : 18) &&
        car.jumpHeight < 9
      ) {
        collision = true;
        const wrecked = round.crash();
        if (!wrecked) car.speed *= 0.45;
        this.burst(round.elapsed, wrecked ? "wreck" : "crash");
        cop.ready = round.elapsed + 7;
        cop.placed = false;
        mesh.visible = false;
      }
    }
    return collision;
  }
}

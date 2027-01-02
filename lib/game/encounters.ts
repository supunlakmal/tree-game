import * as THREE from "three";
import { Round, powers, Power } from "./arcade";
import { PLANET_RADIUS as R } from "./config";
import { BOSS, PATROL_SPEED_STEP, type BossKind, type Level } from "./levels";
import { settled } from "./settled";
import type { Car } from "./car";
import { createCoupe, createWheel } from "./coupe";
import type { Rule } from "./worldRules";

const up = new THREE.Vector3(0, 0, 1);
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

/** Spiked and glowing, so it reads from far away. */
function mine() {
  const group = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.6, 0.3, 0.12),
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x14161b,
    metalness: 0.7,
    roughness: 0.4,
  });
  group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(4.4, 1), glow));
  for (const axis of ["x", "y", "z"] as const) {
    const spike = new THREE.Mesh(new THREE.OctahedronGeometry(1.9, 0), dark);
    spike.scale[axis] = 4.2;
    group.add(spike);
  }
  return group;
}

/** A boss car, and how much of the fight it has left. */
interface Foe {
  kind: BossKind;
  mesh: THREE.Group;
  placed: boolean;
  charging: boolean;
  /** Cannot be hit, or hit the player, before this time. */
  safe: number;
  left: number;
}
/** Seconds between mines, and how long one stays. */
const MINE_EVERY = 1.3;
const MINE_LASTS = 9;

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
  /** Where the car is, in planet space. */
  readonly driver = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private side = new THREE.Vector3();
  private patrolSide = new THREE.Vector3();
  private inverse = new THREE.Quaternion();
  private normal = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private basis = new THREE.Matrix4();
  /** Places only. What they look like is up to PowerUps. */
  readonly tokens = powers.map((kind) => ({
    kind,
    mesh: new THREE.Object3D(),
    ready: 0,
    placed: false,
  }));
  private patrols = Array.from({ length: 4 }, () => ({
    mesh: patrol(),
    ready: 0,
    placed: false,
  }));
  private foes: Foe[] = (
    [
      ["charger", 0xb3120a, 1.55],
      ["bomber", 0xc98a12, 1.55],
      ["twins", 0x6a2bd0, 1.25],
      ["twins", 0x1490c0, 1.25],
    ] as const
  ).map(([kind, paint, size]) => {
    const mesh = patrol(paint);
    mesh.scale.setScalar(size);
    mesh.visible = false;
    return { kind, mesh, placed: false, charging: false, safe: 0, left: 0 };
  });
  private mines = Array.from({ length: 8 }, () => ({
    mesh: mine(),
    until: 0,
  }));
  private nextMine = 0;
  private goal?: Level["goal"];
  private rule: Rule = "classic";
  /** Until the landing. The height alone is rounded to 0 too early. */
  private flying = false;
  /** Seconds in the air and how high, set at take-off. */
  private air = 0.85;
  private lift = 24;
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
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.6, 0.15) }),
    48,
  );
  private fragment = new THREE.Object3D();
  /** Distance to the closest patrol, for the siren. */
  nearest = Infinity;
  private burstSize = 1;
  private burstAt = -1;
  private burstCenter = new THREE.Vector3();

  constructor(private previous: number[]) {
    super();
    for (const item of [...this.tokens, ...this.patrols, ...this.mines]) {
      item.mesh.visible = false;
      this.add(item.mesh);
    }
    this.add(this.ghost, this.chips, ...this.foes.map(({ mesh }) => mesh));
    this.ghost.visible = false;
    this.chips.count = 0;
    this.chips.frustumCulled = false;
  }

  settle() {
    this.jumpHeading = settled(this.jumpHeading);
    for (const { mesh } of [
      ...this.tokens,
      ...this.patrols,
      ...this.foes,
      ...this.mines,
    ])
      mesh.position.set(
        settled(mesh.position.x, 2 ** 13),
        settled(mesh.position.y, 2 ** 13),
        settled(mesh.position.z, 2 ** 13),
      );
  }

  burst(time: number, kind: "palm" | "gold" | "crash" | "wreck") {
    this.burstSize = { palm: 1, gold: 1.35, crash: 1.2, wreck: 2 }[kind];
    if (kind === "gold") this.chips.material.color.setRGB(2.4, 1.4, 0.2);
    else if (kind === "wreck") this.chips.material.color.setRGB(0.6, 1.6, 3.4);
    else this.chips.material.color.setRGB(1.9, 0.6, 0.15);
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
    if (kind === "Ramp") this.launch(car, round);
  }

  /** Throws the car into the air, from a ramp or a bounce pad. */
  launch(car: Car, round: Round) {
    const low = this.rule === "jumps";
    this.air = low ? 1.65 : this.rule === "bounce" ? 1.1 : 0.85;
    this.lift = low ? 42 : this.rule === "bounce" ? 30 : 24;
    this.flying = true;
    this.jumpHeading = car.angle;
    this.jumpStart = round.elapsed;
  }

  /** The car arrived in a place with this rule. */
  enter(rule: Rule) {
    this.rule = rule;
    for (const item of [...this.tokens, ...this.patrols]) {
      item.mesh.visible = item.placed = false;
      item.ready = Math.max(item.ready, 0.01);
    }
  }

  /** Gets everything ready for a new goal. */
  private prepare(round: Round) {
    const { goal } = round.rules;
    const fought = this.goal?.kind === "boss";
    this.goal = goal;
    if (fought || goal.kind === "boss")
      // Bring power-ups close when a fight starts, and spread them out after.
      for (const token of this.tokens) {
        token.mesh.visible = token.placed = false;
        token.ready = Math.max(token.ready, 0.01);
      }
    // The power-up that won a fight would otherwise wreck the next patrols
    // the moment they appear.
    for (const [i, cop] of this.patrols.entries())
      if (!cop.placed) cop.ready = round.elapsed + 3 + 2.5 * i;
    for (const foe of this.foes) {
      const half = goal.boss === "twins" ? 2 : 1;
      foe.left = foe.kind === goal.boss ? goal.target / half : 0;
      foe.mesh.visible = foe.placed = foe.charging = false;
      foe.safe = 0;
    }
    for (const item of this.mines) {
      item.mesh.visible = false;
      item.until = 0;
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

  private fight(foe: Foe, i: number, car: Car, round: Round, dt: number) {
    const { mesh } = foe;
    const wait = foe.safe - round.elapsed;
    const armed = round.protected;
    const charge = armed && wait <= 0;
    // Twins keep to their own side.
    const lane = foe.kind === "twins" ? (i % 2 ? 45 : -45) : 0;
    if (
      !foe.placed ||
      mesh.position.distanceToSquared(this.driver) > 420 ** 2 ||
      (charge && !foe.charging)
    ) {
      this.place(mesh, 240, lane + 50 * Math.sin(++this.sequence * 2.4));
      foe.placed = true;
    }
    foe.charging = charge;
    // It leads the way in plain sight, and turns to charge once the player
    // has a power-up. After a hit it is thrown clear first.
    let speed: number = BOSS.speed;
    this.target.copy(this.driver);
    if (wait > BOSS.safe - 0.9) speed *= -1.6;
    else if (!charge) {
      speed = BOSS.leadSpeed;
      this.target
        .addScaledVector(this.ahead, 190)
        .addScaledVector(
          this.side,
          lane + 60 * Math.sin(round.elapsed * 0.8 + i * 1.5),
        );
      if (foe.kind === "bomber") this.drop(mesh, round);
    }
    const gap = this.chase(
      mesh,
      dt * speed,
      round.elapsed,
      R + 6,
      this.target,
    );
    mesh.visible = wait <= 0 || Math.floor(round.elapsed * 10) % 2 === 0;
    const reach = round.blast > round.elapsed ? 105 : 25;
    if (!dt || wait > 0 || gap > reach || car.jumpHeight > 12) return false;
    foe.safe = round.elapsed + BOSS.safe;
    const won = round.strikeBoss();
    if (won && --foe.left <= 0) mesh.visible = false;
    if (!won) car.speed *= 0.45;
    this.burst(round.elapsed, won ? "wreck" : "crash");
    return true;
  }

  private drop(from: THREE.Object3D, round: Round) {
    if (round.elapsed < this.nextMine) return;
    this.nextMine = round.elapsed + MINE_EVERY;
    const free = this.mines.find(({ until }) => until <= round.elapsed);
    if (!free) return;
    free.until = round.elapsed + MINE_LASTS;
    free.mesh.position.copy(from.position).setLength(R + 5);
    free.mesh.visible = true;
  }

  private sweep(car: Car, round: Round) {
    let hit = false;
    for (const item of this.mines) {
      if (!item.until) continue;
      const near =
        item.mesh.position.distanceToSquared(this.driver) < 16 ** 2 &&
        car.jumpHeight < 9;
      if (!near && item.until > round.elapsed) continue;
      item.until = 0;
      item.mesh.visible = false;
      if (!near) continue;
      hit = true;
      if (round.mine()) car.speed *= 0.6;
      this.burst(round.elapsed, "crash");
    }
    return hit;
  }

  update(
    planet: THREE.Group,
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
    const { kind: goal } = round.rules.goal;
    const boss = goal === "boss" && !round.resting;
    if (round.rules.goal !== this.goal) this.prepare(round);
    for (const [i, token] of this.tokens.entries()) {
      const { mesh, kind } = token;
      if (round.elapsed < token.ready) continue;
      // Only power-ups that can hurt the boss appear during a fight.
      if (boss && (kind === "Magnet" || kind === "Ramp")) continue;
      const close = boss || (goal === "jump" && kind === "Ramp");
      if (
        !token.placed ||
        mesh.position.distanceToSquared(this.driver) > (close ? 230 : 420) ** 2
      ) {
        const first = !token.placed && !token.ready;
        this.place(
          mesh,
          first
            ? [167, 315, 198, 315, 370][i]
            : (close ? 170 : 290) + 40 * Math.sin(this.sequence),
          first
            ? [0, 58, -70, -70, 0][i]
            : (close ? 38 : 105) * Math.sin(++this.sequence * 2.4),
        );
        token.placed = true;
      }
      mesh.position.setLength(R + 11 + 1.6 * Math.sin(round.elapsed * 3 + i));
      const reach = round.magnet > round.elapsed ? 52 : 20;
      if (dt && mesh.position.distanceToSquared(this.driver) < reach ** 2) {
        this.collect(kind, car, round);
        mesh.visible = false;
        // Goals that need a power-up should not stall waiting for one.
        token.ready =
          round.elapsed +
          (goal === "boss" || goal === "wreck"
            ? 3
            : goal === "jump" && kind === "Ramp"
              ? 1
              : 6);
        token.placed = false;
      }
    }
    const jump = (round.elapsed - this.jumpStart) / this.air;
    if (jump < 1)
      car.jumpHeight = 4 * jump * (1 - jump) * this.lift;
    else if (this.flying) {
      this.flying = false;
      car.jumpHeight = 0;
      const straight =
        Math.abs(this.jumpHeading - car.angle) < 0.28 && car.speed > 2;
      // In low gravity the distance flown scores, in tree lengths of 20 units.
      const far = this.rule === "jumps" && straight;
      round.land(
        far ? 100 * Math.round((car.speed * 60 * this.air) / 20) : 0,
        straight,
      );
    }
    round.cops = 0;
    this.nearest = Infinity;
    let collision = dt > 0 && this.sweep(car, round);
    for (const [i, foe] of this.foes.entries())
      if (boss && foe.left > 0)
        collision = this.fight(foe, i, car, round, dt) || collision;
      else foe.mesh.visible = false;
    for (const [i, cop] of this.patrols.entries()) {
      const mesh = cop.mesh;
      if (round.resting || i >= round.rules.patrols) {
        mesh.visible = cop.placed = false;
        continue;
      }
      if (round.elapsed < cop.ready) continue;
      if (
        !cop.placed ||
        mesh.position.distanceToSquared(this.driver) > 390 ** 2
      ) {
        this.place(mesh, 230 + i * 42, (i % 2 ? -1 : 1) * (65 + i * 18));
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
        cop.ready = round.elapsed + (goal === "wreck" ? 4 : 7);
        cop.placed = false;
        mesh.visible = false;
      }
    }
    return collision;
  }
}

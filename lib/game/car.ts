import * as THREE from "three";

import { Wear, wearable } from "./outfit";
import { settled } from "./settled";
import { paintTexture } from "./texture";
import { createBrake, createCoupe, createWheel } from "./coupe";
import { CAR_SURFACE_OFFSET, PLANET_RADIUS } from "./config";
import { DustParticleSystem } from "./dustParticleSystem";

export interface CarOptions {
  paint: string;
  model: number;
  camera: THREE.PerspectiveCamera;
  planetGroup: THREE.Group;
  keyState: Record<number, boolean>;
  worldUp?: THREE.Vector3;
  dustEmitter?: DustParticleSystem;
}

// The server replays runs without drawing them, so it skips the fine detail.
const shown = typeof document !== "undefined";

const defaultWorldUp = new THREE.Vector3(0, 0, 1);

export class Car extends THREE.Object3D {
  maxSpeed = 3;
  boost = false;
  jumpHeight = 0;
  /** Nitro is burning. */
  thrust = false;
  get drifting() {
    const sliding = this.ice && Math.abs(this.angle - this.travel) > 0.2;
    return (
      (sliding || Math.abs(this.steering) > 0.006) && Math.abs(this.speed) > 1.7
    );
  }
  speed = 0;
  angle = 0;
  steering = 0;
  /** On ice the car keeps its old direction for a while after turning. */
  ice = false;
  /** Sideways push from a storm, in radians. */
  wind = 0;
  private travel = 0;
  // Body movement is for show; the simulation never reads it.
  private lastSpeed = 0;
  private lastJump = 0;
  private pitch = { at: 0, rate: 0 };
  private roll = { at: 0, rate: 0 };
  private heave = { at: 0, rate: 0 };
  private rolled = 0;
  private chassis = new THREE.Group();
  /** What the car wears in this place. */
  private readonly wear = new Wear();
  private stripes!: THREE.MeshStandardMaterial;
  private readonly alloys: THREE.MeshStandardMaterial[] = [];
  private underglow!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private brake = new THREE.PointLight(0xff1a0a, 30, 36, 1.4);
  private lamps!: THREE.MeshBasicMaterial;
  private streak!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  readonly lights: THREE.SpotLight[] = [];

  private readonly wheels: THREE.Group[] = [];
  private readonly frontBrakes: THREE.Group[] = [];
  private readonly emitterOffset = new THREE.Vector3(-11, 0, -1);
  private readonly emitterWorld = new THREE.Vector3();
  private readonly emitterBackward = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly desiredCameraPosition = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly rotationAxis = new THREE.Vector3();

  private readonly worldUp: THREE.Vector3;
  private readonly dustEmitter?: DustParticleSystem;

  constructor(private readonly options: CarOptions) {
    super();
    this.add(this.chassis);

    this.worldUp = options.worldUp ?? defaultWorldUp;
    this.dustEmitter = options.dustEmitter;

    this.createBody();
    this.createWheels();
    this.createLights();

    this.position.set(0, 0, PLANET_RADIUS + CAR_SURFACE_OFFSET);
  }

  /** Looks only. Shape, speed and the player's paint stay. */
  dress(wear: Wear) {
    this.wear.copy(wear);
    this.stripes.color.copy(wear.stripe);
    for (const alloy of this.alloys) alloy.color.copy(wear.wheel);
    this.underglow.material.color
      .copy(wear.accent)
      .multiplyScalar(wear.glow);
  }

  settle() {
    this.speed = settled(this.speed);
    this.angle = settled(this.angle);
    this.steering = settled(this.steering);
    this.travel = settled(this.travel);
    this.jumpHeight = settled(this.jumpHeight);
  }

  get braking() {
    const { keyState } = this.options;
    return !!(keyState[40] || keyState[83]) && this.speed > 1;
  }

  /** Lets the body lean, dive and bounce on its springs. Once per frame. */
  animate(frame: number) {
    const dt = Math.min(frame, 0.05);
    if (dt <= 0) return;
    for (const wheel of this.wheels)
      if (wheel.position.x > 0) wheel.rotation.z = -this.steering * 38;
    for (const brake of this.frontBrakes)
      brake.rotation.z = -this.steering * 38;
    if (this.reducedMotion) return;
    const push = THREE.MathUtils.clamp(
      (this.speed - this.lastSpeed) / dt,
      -5,
      5,
    );
    if (this.lastJump > 0.6 && this.jumpHeight <= 0.6) this.heave.rate -= 17;
    this.lastSpeed = this.speed;
    this.lastJump = this.jumpHeight;
    this.rolled += Math.abs(this.speed) * dt * 60;
    const grounded = this.jumpHeight > 0.6 ? 0 : Math.abs(this.speed);
    const bumps =
      (Math.sin(this.rolled * 0.19) + Math.sin(this.rolled * 0.083 + 2)) *
      0.035 *
      grounded;
    const spring = (s: { at: number; rate: number }, goal: number) => {
      s.rate += ((goal - s.at) * 130 - s.rate * 12) * dt;
      s.at += s.rate * dt;
      return s.at;
    };
    this.chassis.rotation.y = spring(
      this.pitch,
      this.jumpHeight > 0.6 ? -0.07 : -push * 0.014,
    );
    this.chassis.rotation.x = spring(
      this.roll,
      -this.steering * this.speed * 2.7,
    );
    this.chassis.position.z = THREE.MathUtils.clamp(
      spring(this.heave, bumps),
      -0.9,
      0.7,
    );
  }

  update(delta: number) {
    const { keyState, planetGroup, camera } = this.options;
    const deltaFactor = delta * 60;
    const steerPower = 0.0008 * deltaFactor;

    const maxSteering = 0.01;

    if (keyState[39] || keyState[68]) {
      this.steering = Math.min(this.steering + steerPower, maxSteering);
    } else if (keyState[37] || keyState[65]) {
      this.steering = Math.max(this.steering - steerPower, -maxSteering);
    } else {
      this.steering *= Math.pow(0.92, deltaFactor);
    }

    if (keyState[38] || keyState[87]) {
      this.speed += this.speed < this.maxSpeed ? 0.04 * deltaFactor : 0;
    } else if (keyState[40] || keyState[83]) {
      this.speed -= this.speed > -this.maxSpeed / 2 ? 0.04 * deltaFactor : 0;
    } else {
      this.speed *= Math.pow(0.96, deltaFactor);
    }

    this.position.z = PLANET_RADIUS + CAR_SURFACE_OFFSET + this.jumpHeight;
    this.thrust = this.boost && !!(keyState[38] || keyState[87]);
    if (this.thrust) this.speed += 0.18 * deltaFactor;
    this.speed =
      THREE.MathUtils.clamp(
        this.speed,
        -this.maxSpeed / 2,
        this.maxSpeed * (this.boost ? 1.45 : 1),
      ) * Math.pow(1 - Math.abs(this.steering / 2), deltaFactor);
    const braking = keyState[40] || keyState[83];
    this.brake.intensity = braking ? 110 : 16;
    this.lamps.color.setScalar(braking ? 9 : 4);
    this.streak.material.opacity =
      (braking ? 1 : 0.5) * Math.max(0, 1 - this.jumpHeight / 5);
    this.angle += this.steering * this.speed * deltaFactor;

    if (this.ice)
      this.travel += (this.angle - this.travel) * (1 - Math.exp(-2.6 * delta));
    else this.travel = this.angle;
    const course = this.travel + this.wind;
    this.forward
      .set(Math.cos(course), -Math.sin(course), 0)
      .normalize();

    this.wheels.forEach((wheel) => {
      wheel.rotation.y += (this.speed * deltaFactor) / 2.65;
    });

    const rotationAmount = (this.speed / PLANET_RADIUS) * deltaFactor;
    if (Math.abs(rotationAmount) > 1e-5) {
      this.rotationAxis.copy(this.forward).cross(this.worldUp);
      if (this.rotationAxis.lengthSq() > 1e-8) {
        planetGroup.rotateOnWorldAxis(
          this.rotationAxis.normalize(),
          rotationAmount,
        );
      }
    }

    this.rotation.z = -this.angle;

    if (this.dustEmitter) {
      this.emitterWorld.copy(this.emitterOffset);
      if (this.speed < 0) this.emitterWorld.x *= -1;
      this.localToWorld(this.emitterWorld);
      this.emitterBackward
        .copy(this.forward)
        .multiplyScalar(this.speed < 0 ? 1 : -1);
      this.dustEmitter.update(
        delta,
        this.emitterWorld,
        this.emitterBackward,
        this.worldUp,
        this.jumpHeight > 1 ? 0 : this.speed,
      );
    }

    this.lights.forEach((light) => {
      light.target.updateMatrixWorld(false);
    });

    this.desiredCameraPosition
      .copy(this.position)
      .addScaledVector(
        this.forward,
        -43 - (this.reducedMotion ? 0 : Math.abs(this.speed) * 2),
      )
      .addScaledVector(this.worldUp, 15);
    camera.position.lerp(this.desiredCameraPosition, 1 - Math.exp(-9 * delta));

    this.lookTarget.copy(this.position).addScaledVector(this.forward, 95);
    camera.lookAt(this.lookTarget);
  }

  private createBody() {
    const { group, lamps, materials } = createCoupe({
      ...this.options,
      detail: shown,
    });
    this.stripes = materials.stripe;
    if (shown) wearable(materials.paint, this.wear);
    this.chassis.add(group);
    this.lamps = lamps;

    const halo = paintTexture(64, 64, (context) => {
    const light = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, "#ff2a1260");
    light.addColorStop(0.3, "#ff100022");
    light.addColorStop(1, "#ff000000");
    context.fillStyle = light;
    context.fillRect(0, 0, 64, 64);
    });
    const glow = new THREE.MeshBasicMaterial({
      map: halo,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    for (const side of [-1, 1]) {
      const flare = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 5.5), glow);
      flare.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
      flare.position.set(-12.6, 3.23 * side, 0.82);
      this.chassis.add(flare);
    }

    // Broken red reflections from the tail lights on the wet ground.
    const reflection = paintTexture(128, 256, (paint) => {
    for (let i = 0; i < 260; i++) {
      const t = Math.random() ** 1.4;
      const lane = i % 2 ? 40 : 88;
      const spread = (Math.random() + Math.random() - 1) * (16 + 34 * t);
      const width = 3 + Math.random() * 13;
      paint.fillStyle =
        "rgba(255," + (i % 5 ? 22 : 74) + ",12," + 0.3 * (1 - t) ** 1.5 + ")";
      paint.beginPath();
      paint.ellipse(
        lane + spread,
        8 + t * 240,
        width,
        1 + Math.random() * 3,
        0,
        0,
        Math.PI * 2,
      );
      paint.fill();
    }
    });
    if (reflection) reflection.colorSpace = THREE.SRGBColorSpace;
    this.streak = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 34),
      new THREE.MeshBasicMaterial({
        map: reflection,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    const pool = paintTexture(64, 64, (c) => {
      const soft = c.createRadialGradient(32, 32, 6, 32, 32, 32);
      soft.addColorStop(0, "#ddd");
      soft.addColorStop(0.35, "#777");
      soft.addColorStop(0.7, "#1c1c1c");
      soft.addColorStop(1, "#000");
      c.fillStyle = soft;
      c.fillRect(0, 0, 64, 64);
    });
    this.underglow = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 27),
      new THREE.MeshBasicMaterial({
        map: pool,
        color: 0,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.underglow.position.z = -3.9;
    this.underglow.renderOrder = 1;
    this.underglow.onBeforeRender = () => {
      // Stays on the ground while the car jumps.
      this.underglow.position.z = -3.9 - this.jumpHeight;
      this.underglow.material.opacity = Math.max(0, 1 - this.jumpHeight / 7);
    };
    this.add(this.underglow);
    this.streak.rotation.z = Math.PI / 2;
    this.streak.position.set(-28.5, 0, -3.9);
    this.streak.renderOrder = 1;
    this.add(this.streak);
    this.brake.position.set(-19, 0, -2.6);
    this.add(this.brake);
    // Soft contact shadow follows the car without a shadow map pass.
    const contact = paintTexture(64, 64, (ctx) => {
    const fade = ctx.createRadialGradient(32, 32, 12, 32, 32, 32);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "#0000");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
    });
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 21),
      new THREE.MeshBasicMaterial({
        map: contact,
        transparent: true,
        depthWrite: false,
      }),
    );
    shadow.position.z = -3.94;
    shadow.onBeforeRender = () => {
      shadow.material.opacity = Math.max(0, 1 - this.jumpHeight / 3);
    };
    this.add(shadow);
  }

  private createWheels() {
    for (const side of [-1, 1])
      for (const x of [-7, 7]) {
        const wheel = createWheel(side, shown);
        const brake = createBrake(side);
        wheel.position.set(x, side * 5.05, -1.35);
        // Steer first, then spin around the axle.
        wheel.rotation.order = "ZYX";
        brake.position.copy(wheel.position);
        this.add(wheel, brake);
        this.wheels.push(wheel);
        this.alloys.push(wheel.userData.alloy);
        if (x > 0) this.frontBrakes.push(brake);
      }
  }

  private createLights() {
    // Falls off slowly: as bright far ahead, but no glare close to the car.
    const beam = new THREE.SpotLight(0xffe9cc, 1500, 260, 0.56, 0.8, 0.9);
    beam.position.set(11, 0, 1);
    beam.target.position.set(60, 0, -5);
    this.add(beam, beam.target);
    this.lights.push(beam);
    if (!shown) return;
    // The same light seen in the haze. Faint, so it never hides the road.
    for (const side of [-1, 1]) {
      const haze = new THREE.Mesh(
        new THREE.CylinderGeometry(8, 0.9, 78, 24, 1, true)
          .translate(0, 39, 0)
          .rotateZ(-Math.PI / 2 - 0.045),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          vertexShader: `
            varying vec3 vSide;
            varying vec3 vSeen;
            varying float vAlong;
            void main() {
              vec4 seen = modelViewMatrix * vec4(position, 1.0);
              vSide = normalMatrix * normal;
              vSeen = -seen.xyz;
              vAlong = position.x / 78.0;
              gl_Position = projectionMatrix * seen;
            }
          `,
          fragmentShader: `
            varying vec3 vSide;
            varying vec3 vSeen;
            varying float vAlong;
            void main() {
              // Thick in the middle and gone at the rim, like a real beam.
              float thick = abs(dot(normalize(vSide), normalize(vSeen)));
              float fade = pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.06, vAlong);
              gl_FragColor = vec4(vec3(1.0, 0.9, 0.74) * 0.085 * pow(thick, 1.5) * fade, 1.0);
            }
          `,
        }),
      );
      haze.position.set(11.6, 3.3 * side, 0.3);
      haze.rotation.z = 0.03 * side;
      haze.renderOrder = 2;
      this.add(haze);
    }
  }
}

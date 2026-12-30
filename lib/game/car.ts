import * as THREE from "three";

import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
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

const defaultWorldUp = new THREE.Vector3(0, 0, 1);

export class Car extends THREE.Object3D {
  maxSpeed = 3;
  boost = false;
  jumpHeight = 0;
  private jets = new THREE.Group();
  get drifting() {
    return Math.abs(this.steering) > 0.006 && Math.abs(this.speed) > 1.7;
  }
  speed = 0;
  angle = 0;
  steering = 0;
  private chassis = new THREE.Group();
  private brake = new THREE.PointLight(0xff1308, 38, 17, 1.7);
  private reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  readonly lights: THREE.SpotLight[] = [];

  private readonly wheels: THREE.Mesh[] = [];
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
    const flame = new THREE.MeshBasicMaterial({
      color: 0x3cd9ff,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.6,
    });
    for (const y of [-3.7, 3.7]) {
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.62, 6, 10), flame);
      jet.rotation.z = Math.PI / 2;
      jet.position.set(-15, y, -1.8);
      const core = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 3.6, 8),
        new THREE.MeshBasicMaterial({ color: 0xcfffff }),
      );
      core.rotation.z = Math.PI / 2;
      core.position.set(-13.5, y, -1.8);
      this.jets.add(jet, core);
    }
    this.jets.visible = false;
    this.add(this.jets);
    this.createLights();

    this.castShadow = true;
    this.receiveShadow = true;

    this.position.set(0, 0, PLANET_RADIUS + CAR_SURFACE_OFFSET);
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
    this.jets.visible = this.boost && !!(keyState[38] || keyState[87]);
    if (this.boost) {
      this.jets.scale.x = 0.95 + Math.random() * 0.12;
      if (keyState[38] || keyState[87]) this.speed += 0.18 * deltaFactor;
    }
    this.speed =
      THREE.MathUtils.clamp(
        this.speed,
        -this.maxSpeed / 2,
        this.maxSpeed * (this.boost ? 1.45 : 1),
      ) * Math.pow(1 - Math.abs(this.steering / 2), deltaFactor);
    this.brake.intensity = keyState[40] || keyState[83] ? 150 : 38;
    this.chassis.rotation.x = this.reducedMotion
      ? 0
      : -this.steering * this.speed * 1.6;
    this.angle += this.steering * this.speed * deltaFactor;

    this.forward
      .set(Math.cos(this.angle), -Math.sin(this.angle), 0)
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
    const paint = new THREE.MeshPhongMaterial({
      color: this.options.paint,
      specular: 0xffffff,
      shininess: 32,
    });
    const black = new THREE.MeshPhongMaterial({
      color: 0x111521,
      shininess: 60,
    });
    const glass = new THREE.MeshPhongMaterial({
      color: 0x162038,
      specular: 0x91adff,
      shininess: 18,
    });
    const box = (
      x: number,
      y: number,
      z: number,
      l: number,
      w: number,
      h: number,
      material: THREE.Material,
      r = 0.18,
    ) => {
      const mesh = new THREE.Mesh(
        new RoundedBoxGeometry(l, w, h, 2, r),
        material,
      );
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      this.chassis.add(mesh);
      return mesh;
    };
    box(0, 0, 0, 23, 11, 4.4, paint, 1.2);
    box(0, 0, -2, 23.1, 11.1, 0.8, black);
    box(-0.8, 0, 2.6, 12, 9.8, 4.8, glass, 1.8);
    box(-1, 0, 5, 8.1, 8.2, 0.42, paint);
    box(-6.2, 0, 3.55, 4.4, 8.1, 0.3, glass).rotation.y = -0.64;
    for (const side of [-1, 1]) {
      box(-6.2, 4.1 * side, 3.55, 4.5, 0.46, 0.42, paint).rotation.y = -0.64;
      box(-11.4, 3.7 * side, -1.8, 1, 1.8, 0.7, black);
    }
    box(-11.45, 0, 0.65, 0.3, 10.3, 1.9, black);
    box(-11.55, 0, -1, 0.22, 2.8, 0.95, black);
    box(-10, 0, 4.1, 1.9, 12.3 + this.options.model, 0.42, black);
    if (this.options.model > 0) {
      for (const y of [-1, 1]) {
        box(-8.9, y, 2.23, 4, 0.85, 0.08, black);
        box(-1, y, 5.24, 7.6, 0.85, 0.08, black);
        if (this.options.model === 2)
          box(-10, 6.8 * y, 4.4, 2.5, 0.3, 1.7, paint);
      }
    }
    const red = new THREE.MeshBasicMaterial({ color: 0xff1e0b });
    const led = new THREE.MeshBasicMaterial({ color: 0xfff0c1 });
    const halo = document.createElement("canvas");
    halo.width = halo.height = 64;
    const context = halo.getContext("2d")!;
    const light = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, "#ff3919e8");
    light.addColorStop(0.32, "#ff100065");
    light.addColorStop(1, "#ff000000");
    context.fillStyle = light;
    context.fillRect(0, 0, 64, 64);
    const glow = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(halo),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const ring = new THREE.TorusGeometry(0.6, 0.19, 8, 24);
    for (const side of [-1, 1]) {
      box(-10, side * 3.5, 3, 0.8, 0.25, 2, black);
      box(3, side * 5.7, 2.5, 1, 1.6, 0.8, paint);
      box(11.4, side * 3.7, 0.7, 0.3, 2.6, 0.8, led);
      for (const y of [2.36, 4.05]) {
        const lamp = new THREE.Mesh(ring, red);
        lamp.rotation.y = Math.PI / 2;
        lamp.position.set(-11.7, y * side, 0.65);
        this.chassis.add(lamp);
        const core = new THREE.Mesh(new THREE.CircleGeometry(0.33, 16), led);
        core.rotation.y = -Math.PI / 2;
        core.position.set(-11.72, y * side, 0.65);
        this.chassis.add(core);
        const flare = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), glow);
        flare.rotation.y = -Math.PI / 2;
        flare.position.set(-12, y * side, 0.65);
        this.chassis.add(flare);
      }
    }
    this.brake.position.set(-13, 0, -0.6);
    this.add(this.brake);
    // Soft contact shadow follows the car without a shadow map pass.
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const fade = ctx.createRadialGradient(32, 32, 12, 32, 32, 32);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "#0000");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 21),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(canvas),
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
    const rubber = new THREE.MeshPhongMaterial({ color: 0x090912 });
    const alloy = new THREE.MeshPhongMaterial({ color: 0x697382 });
    const tire = new THREE.CylinderGeometry(2.65, 2.65, 2, 24);
    for (const side of [-1, 1])
      for (const x of [-7, 7]) {
        const wheel = new THREE.Mesh(tire, rubber);
        wheel.position.set(x, side * 5, -1.35);
        for (let i = 0; i < 3; i++) {
          const spoke = new THREE.Mesh(
            new THREE.BoxGeometry(3.65, 0.15, 0.35),
            alloy,
          );
          spoke.position.y = side * 1.04;
          spoke.rotation.y = (i * Math.PI) / 3;
          wheel.add(spoke);
        }
        this.add(wheel);
        this.wheels.push(wheel);
      }
  }

  private createLights() {
    const beam = new THREE.SpotLight(0xffefd6, 4400, 235, 0.59, 0.78, 1.35);
    beam.position.set(11, 0, 1);
    beam.target.position.set(60, 0, -5);
    this.add(beam, beam.target);
    this.lights.push(beam);
  }
}

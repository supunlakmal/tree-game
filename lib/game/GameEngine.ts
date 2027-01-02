import type { Hud, Profile } from "./arcade";
import { STEP, Simulation, controls } from "./simulation";

import * as THREE from "three";

import { DriveAudio } from "./DriveAudio";
import { CAMERA_FOV, PLANET_RADIUS } from "./config";
import { DustParticleSystem } from "./dustParticleSystem";
import { AirParticles } from "./air";
import { Backdrop } from "./backdrop";
import { Cinema } from "./cinema";
import { TreeShade } from "./environment";
import { Mirror } from "./mirror";
import { brightPicture } from "./picture";
import { Portal, PortalPass } from "./portal";
import { scenes } from "./scenes";
import type { Side } from "./trip";
import { PowerEffects, PowerUps } from "./powerups";
import { MIRROR, MOTION, Quality, SHADE, type Graphics } from "./quality";
import { Scenery } from "./visuals";

/** Strength of the glow around lights. */
const GLOW = 0.3;

export interface GameEngineOptions {
  container: HTMLDivElement;
  profile: Profile;
  onHud: (hud: Hud) => void;
  ghost: number[];
  replay?: number[];
  /** Decides the places and goals of the run. */
  seed: number;
}

export class GameEngine {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(
    CAMERA_FOV,
    window.innerWidth / window.innerHeight,
    0.1,
    PLANET_RADIUS * 6,
  );
  private readonly renderer = new THREE.WebGLRenderer({
    powerPreference: "high-performance",
  });
  private cinema!: Cinema;
  private view!: PortalPass;
  private readonly mirror = new Mirror();
  private air!: AirParticles;
  private shade!: TreeShade;
  private scenery!: Scenery;
  private powerUps!: PowerUps;
  private effects!: PowerEffects;
  private readonly clock = new THREE.Clock();
  private readonly dustSystem = new DustParticleSystem(220);
  private readonly sim: Simulation;
  private accumulator = 0;
  private lastHud = "";
  readonly reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  // Phones start lighter and may still step down further.
  private readonly phone = window.matchMedia("(pointer: coarse)").matches;
  private readonly quality = new Quality(this.phone);
  /** Counts up between changes, as loading and portals are not normal driving. */
  private calm = -2;
  /** Two slow portals and the rest of the run fades from place to place. */
  private patience = this.reduce ? 0 : 2;
  private portalTime = 0;
  private portalFrames = 0;
  private sun!: THREE.DirectionalLight;
  private driving = false;
  readonly audio: DriveAudio;
  private baseFov = CAMERA_FOV;
  private shake = 0;
  private pulse = 0;
  private readonly steady = new THREE.Vector3();
  private readonly steadyTurn = new THREE.Quaternion();
  private readonly look = new THREE.Vector3();
  private bank = 0;
  private split = 0;
  /** 1 while the opening shot circles the car, 0 once it is behind it. */
  private opening = 0;
  private openingTime = 0;
  private readonly worldUp = new THREE.Vector3(0, 0, 1);

  private resizeHandler?: () => void;
  private visualViewportHandler?: () => void;
  private backdrop!: Backdrop;
  private readonly portals: [Portal, Portal] = [new Portal(), new Portal()];
  /** The world on screen. The camera may be through just before the car is. */
  private world = 1;
  private animationId?: number;
  private disposed = false;

  constructor(private readonly options: GameEngineOptions) {
    this.audio = new DriveAudio();
    const { world, car, paint } = options.profile;
    this.sim = new Simulation({
      world,
      car,
      seed: options.seed,
      paint,
      ghost: options.ghost,
      replay: options.replay,
      reduce: this.reduce,
      camera: this.camera,
      dust: this.dustSystem,
    });
    this.driving = !!options.replay;
    this.opening = this.driving || this.reduce ? 0 : 1;
    this.initializeScene();
    this.initializeRenderer();
    this.initializeWorld();
    this.initializePlayer();
    this.initializeEventHandlers();
  }

  get inputs() {
    return this.sim.inputs;
  }
  get encounters() {
    return this.sim.encounters;
  }
  private get round() {
    return this.sim.round;
  }
  private get car() {
    return this.sim.car;
  }
  private get keyState() {
    return this.sim.keyState;
  }

  start() {
    if (this.disposed || this.animationId !== undefined) return;
    this.clock.start();
    if (this.driving) this.audio.unlock();
    this.render();
  }

  stop() {
    this.audio.pause();
    this.halt();
  }

  private halt() {
    for (const key in this.keyState) this.keyState[key] = false;
    if (this.animationId !== undefined) {
      cancelAnimationFrame(this.animationId);
      this.animationId = undefined;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.audio.dispose();
    this.removeEventHandlers();

    const { container } = this.options;
    if (container && this.renderer.domElement.parentElement === container) {
      container.removeChild(this.renderer.domElement);
    }

    this.scene.remove(this.dustSystem.points);
    this.dustSystem.dispose();

    this.scene.traverse((object) => {
      if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        for (const key of ["map", "bumpMap", "roughnessMap", "normalMap"])
          object.material[key]?.dispose();
        object.material.dispose();
      }
    });

    this.backdrop.dispose();
    this.portals.forEach((portal) => portal.dispose());
    this.sim.fx.dispose();
    this.view.dispose();
    this.cinema.dispose();
    this.mirror.dispose();
    this.air.dispose();
    this.renderer.dispose();
    // Instant retries would otherwise pile up live WebGL contexts.
    this.renderer.forceContextLoss();
  }

  setKeyState(keyCode: number, isPressed: boolean) {
    if (
      this.options.replay ||
      this.animationId === undefined ||
      !controls.includes(keyCode)
    )
      return;
    if (
      isPressed &&
      !this.keyState[keyCode] &&
      [38, 40, 87, 83].includes(keyCode)
    ) {
      this.audio.unlock();
      if (!this.driving) {
        this.driving = true;
        this.publish();
      }
    }
    this.keyState[keyCode] = isPressed;
  }

  private initializeScene() {
    this.scene.fog = new THREE.Fog(
      0x000000,
      75,
      460,
    );
  }

  private initializeRenderer() {
    const { container } = this.options;

    // Checking waits for the GPU, which shows as a stutter.
    this.renderer.debug.checkShaderErrors =
      process.env.NODE_ENV !== "production";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.view = new PortalPass(
      this.scene,
      this.camera,
      this.portals,
      this.phone ? 0.4 : 0.65,
      (side) =>
        this.backdrop.dress(
          side === undefined ? undefined : this.sim.trip.doors[side].place,
        ),
    );
    // Before they are first used.
    for (const { picture } of [this.mirror, ...this.portals])
      Object.assign(picture.texture, brightPicture(this.renderer));
    this.cinema = new Cinema(
      this.renderer,
      this.view,
      this.camera,
      this.sim.planet,
      this.car,
      this.phone,
    );
    this.updateRendererSize();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000);

    container.appendChild(this.renderer.domElement);

    this.resizeHandler = () => {
      this.updateRendererSize();
    };
    window.addEventListener("resize", this.resizeHandler);

    if (window.visualViewport) {
      this.visualViewportHandler = () => {
        this.updateRendererSize();
      };
      window.visualViewport.addEventListener(
        "resize",
        this.visualViewportHandler,
      );
    }
  }

  private placePalms() {
    const { palms, planet, windTime } = this.sim;
    palms.draw(planet, windTime, this.car.angle, this.camera);
    this.shade.update();
  }

  /** Drops effects that are too heavy at the current sharpness. */
  private trim() {
    const { effects, sharpness } = this.quality;
    const { level } = sharpness;
    const { use } = this.cinema;
    use.shade = use.shafts = effects >= SHADE;
    use.motion = effects >= MOTION && !this.reduce;
    // The glow goes before the shadows.
    use.glow = level >= 0.7;
    // Switching shadow maps off would rebuild every shader. This only stops
    // drawing them and makes them clear.
    this.renderer.shadowMap.autoUpdate = level >= 0.7;
    this.sun.shadow.intensity = level >= 0.7 ? 1 : 0;
  }

  private measure(frame: number) {
    if (this.portals[0].open) {
      this.calm = -1;
      this.portalTime += frame;
      this.portalFrames++;
      return;
    }
    if (this.portalTime) {
      if (this.portalFrames / this.portalTime < 40) this.patience--;
      this.portalTime = this.portalFrames = 0;
    }
    this.calm += Math.min(frame, 0.25);
    if (this.calm < 0) return this.quality.reset();
    const change = this.quality.add(frame);
    if (!change) return;
    this.calm = -1;
    this.trim();
    if (change === "sharpness") this.updateRendererSize();
  }

  /** The player picked another setting while the game was paused. */
  setGraphics(choice: Graphics) {
    const { sharpness } = this.quality;
    this.quality.pick(choice);
    if (choice === "high" && sharpness.level < 1) {
      sharpness.level = 1;
      this.updateRendererSize();
    }
    this.trim();
    this.calm = -1;
  }

  private updateRendererSize() {
    const { container } = this.options;
    const width = container.clientWidth || window.innerWidth || 1;
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const height = container.clientHeight || viewportHeight || 1;

    const ratio = Math.min(
      window.devicePixelRatio,
      this.phone ? 1.35 : 1.6,
      Math.sqrt(2200000 / (width * height)),
    );
    const sharp = ratio * this.quality.sharpness.level;
    this.renderer.setPixelRatio(sharp);
    this.camera.aspect = width / Math.max(height, 1);
    this.baseFov = this.camera.aspect < 0.72 ? 77 : CAMERA_FOV;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.cinema.setSize(Math.floor(width * sharp), Math.floor(height * sharp));
    this.mirror.setSize(
      this.phone ? 1 : width * sharp,
      this.phone ? 1 : height * sharp,
    );
  }

  private initializeWorld() {
    this.scene.add(this.sim.planet);

    const rim = new THREE.DirectionalLight(0xffffff, 2.1);
    rim.position.set(290, 110, PLANET_RADIUS + 118);
    rim.target.position.set(0, 0, PLANET_RADIUS);
    rim.castShadow = true;
    rim.shadow.mapSize.setScalar(this.phone ? 512 : 2048);
    Object.assign(rim.shadow.camera, {
      left: -155,
      right: 155,
      top: 155,
      bottom: -155,
      near: 10,
      far: 630,
    });
    rim.shadow.camera.updateProjectionMatrix();
    rim.shadow.normalBias = 0.35;
    // Wider edges, as a real sun or moon is not a single point.
    rim.shadow.radius = this.phone ? 1.4 : 2.6;
    this.scene.add(rim.target);
    // Cool moonlight from behind keeps the back of the car readable.
    const moon = new THREE.DirectionalLight(0x9fb8ff, 0.4);
    moon.position.set(-160, 120, PLANET_RADIUS + 150);
    moon.target = rim.target;
    this.sun = rim;
    this.scene.add(rim, moon);
    this.scene.add(this.dustSystem.points);
    const { planet, palms } = this.sim;
    const { world } = this.options.profile;
    const start = this.sim.trip.place;
    this.scenery = new Scenery(world, palms.positions, this.phone);
    planet.add(this.scenery);
    this.shade = new TreeShade(palms);
    planet.add(this.shade);
    this.air = new AirParticles(this.phone ? 260 : 800, this.reduce);
    this.scene.add(this.air.points);
    this.powerUps = new PowerUps(this.encounters.tokens, this.reduce);
    planet.add(this.powerUps);
    this.effects = new PowerEffects(this.phone, this.reduce);
    this.car.add(this.effects);
    this.backdrop = new Backdrop(
      this.scene,
      this.renderer,
      rim,
      { planet, palms, scenery: this.scenery, dust: this.dustSystem, car: this.car, fx: this.sim.fx, cinema: this.cinema, mirror: this.mirror, air: this.air },
      start,
      this.phone,
    );
    this.audio.root = scenes[start].root;
    this.sim.palms.onFall = (tree, heading) =>
      this.scenery.shatter(tree, heading, Math.abs(this.car.speed) * 60);
  }

  private initializePlayer() {
    this.scene.add(this.car);

    const initialForward = new THREE.Vector3(1, 0, 0);
    this.camera.position
      .copy(this.car.position)
      .addScaledVector(initialForward, -43)
      .addScaledVector(this.worldUp, 15);
    this.camera.up.copy(this.worldUp);
    const initialLookTarget = this.car.position
      .clone()
      .addScaledVector(initialForward, 95);
    this.camera.lookAt(initialLookTarget);
    for (const { group } of this.portals) this.scene.add(group);
    // Before the first drawing, or the colours of the trees would reach the
    // GPU too late and the trees would stay black without shadows.
    this.placePalms();
    this.view.warm(this.renderer, this.cinema.target);
    this.trim();
  }

  private initializeEventHandlers() {
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);

    document.body.addEventListener("keydown", this.handleKeyDown);
    document.body.addEventListener("keyup", this.handleKeyUp);
  }

  private removeEventHandlers() {
    if (this.resizeHandler) {
      window.removeEventListener("resize", this.resizeHandler);
      this.resizeHandler = undefined;
    }
    if (this.visualViewportHandler && window.visualViewport) {
      window.visualViewport.removeEventListener(
        "resize",
        this.visualViewportHandler,
      );
      this.visualViewportHandler = undefined;
    }
    document.body.removeEventListener("keydown", this.handleKeyDown);
    document.body.removeEventListener("keyup", this.handleKeyUp);
  }

  private handleKeyDown(event: KeyboardEvent) {
    this.setKeyState(event.keyCode, true);
    if (event.key.startsWith("Arrow")) event.preventDefault();
  }

  private handleKeyUp(event: KeyboardEvent) {
    this.setKeyState(event.keyCode, false);
    if (event.key.startsWith("Arrow")) event.preventDefault();
  }

  private render = () => {
    this.animationId = requestAnimationFrame(this.render);

    const frame = this.clock.getDelta();
    this.measure(frame);

    // Replay the same input masks at a fixed simulation rate on every display.
    if (this.driving) {
      this.accumulator += Math.min(frame, 0.25);
      while (this.accumulator >= STEP) {
        this.accumulator -= STEP;
        if (
          this.options.replay &&
          this.inputs.length >= this.options.replay.length
        ) {
          this.round.time = 0;
          break;
        }
        this.simulate();
        if (this.round.time <= 0) break;
      }
      this.playCues();
      this.publish();
      if (this.round.time <= 0) {
        this.halt();
        this.audio.finish(
          !this.options.replay && this.round.score > this.options.profile.best,
        );
        return;
      }
    } else {
      this.sim.idle(frame);
    }
    this.placePalms();
    this.car.animate(frame);
    this.scenery.update(frame, this.car, this.sim.planet);
    this.powerUps.update(frame, this.encounters.driver);
    this.effects.update(
      frame,
      this.car,
      this.round,
      this.dustSystem.points.material.uniforms.uColor.value,
    );
    const speed = this.car.speed / this.car.maxSpeed;
    const throttle =
      speed < 0
        ? this.keyState[40] || this.keyState[83]
        : this.keyState[38] || this.keyState[87];
    this.audio.update(speed, Boolean(throttle), this.car.drifting, {
      multiplier: this.round.multiplier,
      patrol: this.encounters.nearest,
      boss: this.round.rules.goal.kind === "boss",
    });
    const { storm } = this.sim.fx;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 75 - 65 * storm;
    fog.far = 460 - 250 * storm;
    this.animateCamera(frame);
    this.updatePortals(frame);
    this.air.update(
      frame,
      this.sim.planet,
      this.car.position,
      this.renderer.domElement.height,
    );
    this.reflect(frame);
    this.cinema.render(frame);
    // The car eases from the camera position, so the shake must not stick.
    this.camera.position.copy(this.steady);
    this.camera.quaternion.copy(this.steadyTurn);
  };

  /** Puddles and ice. Portals already draw the world twice, so not then. */
  private reflect(frame: number) {
    const { ground, wet } = this.backdrop;
    this.mirror.render(
      this.renderer,
      this.scene,
      this.camera,
      this.sim.planet,
      [ground, this.scenery, this.shade, this.sim.fx, this.air.points],
      this.quality.effects >= MIRROR &&
        wet > 0 &&
        !this.portals.some(({ open }) => open),
      frame,
    );
  }

  private updatePortals(frame: number) {
    const { gate, trip } = this.sim;
    const { portals, backdrop } = this;
    const fades = this.patience <= 0;
    const arrived = this.world > trip.world;
    backdrop.update(
      frame,
      arrived ? [] : trip.doors.map(({ place }) => place),
      this.camera.position,
    );
    let through = false;
    if (gate && !arrived)
      for (const side of [0, 1] as const) {
        const { place, hard } = trip.doors[side];
        const portal = portals[side];
        // Red warns of the hard one.
        if (!portal.open) portal.start(hard ? 0xff3a1e : 0x58e6ff);
        portal.clear = !fades && backdrop.has(place);
        if (portal.update(frame, gate, side, this.car.jumpHeight, this.camera))
          through = true;
      }
    if (through) this.arrive(trip.doors[gate!.side].place);
    else if (trip.world > this.world) this.arrive(trip.place);
  }

  /** Shows the new place around the car. */
  private arrive(place: number) {
    this.world++;
    this.portals.forEach((portal) => portal.close());
    const fade = this.patience <= 0;
    this.backdrop.cross(place, fade);
    this.audio.root = scenes[place].root;
    this.audio.cue({ kind: "portal" });
    if (this.reduce) return;
    this.pulse = 1.6;
    this.split = 0.03;
    this.shake = Math.max(this.shake, 1.6);
  }

  private animateCamera(frame: number) {
    this.steady.copy(this.camera.position);
    this.steadyTurn.copy(this.camera.quaternion);
    if (this.reduce) return;
    this.openingShot(frame);
    const pace = Math.abs(this.car.speed) / this.car.maxSpeed;
    const fov =
      this.baseFov + Math.min(1, pace) * 5 + (this.car.boost ? 9 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-6 * frame));
      this.camera.updateProjectionMatrix();
    }
    this.pulse *= Math.exp(-4 * frame);
    this.cinema.glow = GLOW * (1 + this.pulse * 1.2);
    const ease = 1 - Math.exp(-5 * frame);
    this.bank += (this.car.steering * this.car.speed * 1.5 - this.bank) * ease;
    this.camera.rotateZ(this.bank);
    const { cinema } = this;
    // Real motion blur does most of it where the device can.
    const streaks =
      this.quality.sharpness.level < 0.7 ? 0 : cinema.use.motion ? 0.35 : 1;
    const blur = Math.max(0, pace - 0.55) * 0.16 + (this.car.boost ? 0.07 : 0);
    cinema.blur += (blur * streaks - cinema.blur) * ease;
    this.split *= Math.exp(-5 * frame);
    cinema.split = this.split;
    this.shake *= Math.exp(-7 * frame);
    if (this.shake < 0.02) return;
    this.camera.translateX((Math.random() - 0.5) * this.shake);
    this.camera.translateY((Math.random() - 0.5) * this.shake);
  }

  /** Circles from the front of the car to the driving view. */
  private openingShot(frame: number) {
    if (this.opening <= 0) return;
    this.openingTime += Math.min(frame, 0.05);
    if (this.driving) this.opening *= Math.exp(-5.5 * frame);
    else {
      const t = Math.min(1, this.openingTime / 4.2);
      this.opening = 1 - t * t * (3 - 2 * t);
    }
    if (this.opening < 0.002) {
      this.opening = 0;
      return;
    }
    const w = this.opening;
    const { position, angle } = this.car;
    const turn = Math.PI - angle + w * 2.55;
    const distance = 43 - 12 * w;
    this.camera.position.set(
      position.x + Math.cos(turn) * distance,
      position.y + Math.sin(turn) * distance,
      position.z + 15 - 11 * w,
    );
    this.look
      .set(Math.cos(angle), -Math.sin(angle), 0)
      .multiplyScalar(95 * (1 - w) ** 2)
      .add(position);
    this.camera.lookAt(this.look);
  }

  private vibrate(kind: string) {
    const pattern: Record<string, number | number[]> = {
      bust: 90,
      burn: 60,
      mine: 90,
      mud: 30,
      wreck: [30, 30, 60],
      boss: [30, 30, 60],
      gold: 25,
      level: [20, 40, 20],
    };
    if (this.phone && !this.reduce && pattern[kind])
      navigator.vibrate?.(pattern[kind]);
  }

  private playCues() {
    for (const cue of this.round.cues.splice(0)) {
      this.audio.cue(cue);
      this.vibrate(cue.kind);
      if (cue.kind === "pickup") this.effects.collect(cue.power);
      if (cue.kind === "wreck" || cue.kind === "boss") this.effects.strike();
      if (["bust", "burn", "mine"].includes(cue.kind)) {
        this.shake = 4;
        this.split = 0.022;
      }
      if (cue.kind === "wreck" || cue.kind === "boss") {
        this.shake = 3;
        this.split = 0.014;
      }
      if (cue.kind === "mud") this.shake = Math.max(this.shake, 2);
      if (cue.kind === "gold") this.shake = Math.max(this.shake, 1.4);
      if (cue.kind === "level") this.pulse = 1;
    }
  }

  private simulate() {
    const { hits, collision } = this.sim.step();
    if (hits >= 3) this.shake = Math.max(this.shake, 2);
    if (hits || collision)
      this.audio.hit(Math.min(1, Math.abs(this.car.speed) / this.car.maxSpeed));
  }

  private publish() {
    const r = this.round;
    const speed = Math.round(Math.abs(this.car.speed) * 60);
    const { gate, trip, fx } = this.sim;
    // Ten updates a second keep the gauges smooth without flooding React.
    const key = [
      Math.ceil(r.time),
      Math.floor(r.elapsed * 10),
      r.chain,
      r.event,
      r.cops,
      gate?.side,
    ].join("/");
    if (key !== this.lastHud) {
      this.lastHud = key;
      this.options.onHud({
        ...r.hud(),
        speed,
        storm: fx.storm,
        arrival: !r.resting && r.elapsed - r.worldStart < 2.6,
        doors: gate
          ? trip.doors.map((door, side) => ({
              ...door,
              chosen: gate.side === (side as Side),
            }))
          : [],
      });
    }
  }
}

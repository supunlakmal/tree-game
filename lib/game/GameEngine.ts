import { Round, cars, paints, worlds, type Hud, type Profile } from "./arcade";
import { Encounters } from "./encounters";

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

import { Car } from "./car";
import { DriveAudio } from "./DriveAudio";
import { CAMERA_FOV, PLANET_RADIUS, COLLISION_THRESHOLD } from "./config";
import { DustParticleSystem } from "./dustParticleSystem";
import { WorldFx } from "./worldFx";
import { ICE, stormAt } from "./worldRules";
import { PalmField, createPlanetSurface, createSkyDome } from "./environment";

const controls = [37, 38, 39, 40, 65, 68, 83, 87];
export interface GameEngineOptions {
  container: HTMLDivElement;
  profile: Profile;
  onHud: (hud: Hud) => void;
  ghost: number[];
  replay?: number[];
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
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private environment?: THREE.WebGLRenderTarget;
  private readonly clock = new THREE.Clock();
  private readonly planetGroup = new THREE.Group();
  private readonly keyState: Record<number, boolean> = {};
  private readonly palms: PalmField;
  private readonly fx: WorldFx;
  readonly encounters: Encounters;
  readonly inputs: number[] = [];
  private round = new Round();
  private accumulator = 0;
  private lastHud = "";
  private slow = 0;
  private reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  private frameTime = 0;
  private frames = 0;
  private quality = 1;
  private driving = false;
  readonly audio: DriveAudio;
  private baseFov = CAMERA_FOV;
  private shake = 0;
  private pulse = 0;
  private readonly steady = new THREE.Vector3();
  private windTime = 0;
  private readonly worldUp = new THREE.Vector3(0, 0, 1);

  private resizeHandler?: () => void;
  private visualViewportHandler?: () => void;
  private car!: Car;
  private dustSystem!: DustParticleSystem;
  private skyAssets: ReturnType<typeof createSkyDome> | null = null;
  private animationId?: number;
  private disposed = false;

  constructor(private readonly options: GameEngineOptions) {
    this.audio = new DriveAudio(options.profile.world);
    this.palms = new PalmField(options.profile.world);
    this.fx = new WorldFx(options.profile.world, this.palms.positions);
    this.encounters = new Encounters(
      options.profile.world === 5,
      options.ghost,
    );
    this.driving = !!options.replay;
    this.initializeScene();
    this.initializeRenderer();
    this.initializeWorld();
    this.initializePlayer();
    this.initializeEventHandlers();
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

    if (this.dustSystem) {
      this.scene.remove(this.dustSystem.points);
      this.dustSystem.dispose();
    }

    this.scene.traverse((object) => {
      if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        for (const key of ["map", "bumpMap", "roughnessMap"])
          object.material[key]?.dispose();
        object.material.dispose();
      }
    });

    this.environment?.dispose();
    this.composer.passes.forEach((pass) => pass.dispose());
    this.composer.dispose();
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
      worlds[this.options.profile.world].fog,
      75,
      460,
    );
  }

  private initializeRenderer() {
    const { container } = this.options;

    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    // Render in high dynamic range so only real light sources bloom.
    this.composer = new EffectComposer(
      this.renderer,
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples: 4,
      }),
    );
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.55, 1);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.updateRendererSize();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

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

  private updateRendererSize() {
    const { container } = this.options;
    const width = container.clientWidth || window.innerWidth || 1;
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const height = container.clientHeight || viewportHeight || 1;

    const ratio = Math.min(
      window.devicePixelRatio,
      1.6,
      Math.sqrt(2200000 / (width * height)),
    );
    this.renderer.setPixelRatio(ratio * this.quality);
    this.camera.aspect = width / Math.max(height, 1);
    this.baseFov = this.camera.aspect < 0.72 ? 77 : CAMERA_FOV;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio * this.quality);
    this.composer.setSize(width, height);
    // Bloom is soft, so half resolution looks the same and costs far less.
    const scale = (ratio * this.quality) / 2;
    this.bloom.setSize(width * scale, height * scale);
  }

  private initializeWorld() {
    this.scene.add(this.planetGroup);

    const world = worlds[this.options.profile.world];
    const sky = new THREE.HemisphereLight(0x9db9ff, world.rim, world.ambient);
    sky.position.copy(this.worldUp);
    const rim = new THREE.DirectionalLight(world.rim, 2.1);
    rim.position.set(290, 110, PLANET_RADIUS + 118);
    rim.target.position.set(0, 0, PLANET_RADIUS);
    rim.castShadow = true;
    rim.shadow.mapSize.setScalar(1024);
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
    this.scene.add(rim.target);
    // Cool moonlight from behind keeps the back of the car readable.
    const moon = new THREE.DirectionalLight(0x9fb8ff, 0.4);
    moon.position.set(-160, 120, PLANET_RADIUS + 150);
    moon.target = rim.target;
    this.scene.add(sky, rim, moon);
    this.planetGroup.add(
      createPlanetSurface(world.ground),
      this.palms,
      this.encounters,
      this.fx,
    );
    this.skyAssets = createSkyDome(this.options.profile.world);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const surroundings = new THREE.Scene();
    surroundings.add(this.skyAssets);
    this.environment = pmrem.fromScene(
      surroundings,
      0,
      1,
      PLANET_RADIUS * 6,
    );
    pmrem.dispose();
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 1.5;
    this.scene.add(this.skyAssets);
    this.dustSystem = new DustParticleSystem(220);
    this.scene.add(this.dustSystem.points);
  }

  private initializePlayer() {
    this.car = new Car({
      model: this.options.profile.car,
      paint: paints[this.options.profile.paint],
      camera: this.camera,
      planetGroup: this.planetGroup,
      keyState: this.keyState,
      worldUp: this.worldUp,
      dustEmitter: this.dustSystem,
    });

    this.car.maxSpeed = cars[this.options.profile.car].speed;
    this.car.ice = this.options.profile.world === ICE;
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
    this.frameTime += frame;
    this.frames++;
    if (this.frameTime >= 1.5) {
      const fps = this.frames / this.frameTime;
      const next = THREE.MathUtils.clamp(
        this.quality + (fps < 44 ? -0.12 : fps > 57 ? 0.04 : 0),
        0.55,
        1,
      );
      if (next !== this.quality) {
        this.quality = next;
        // Bloom goes first and stays off for the run, then shadows.
        if (next < 0.8) this.bloom.enabled = false;
        this.renderer.shadowMap.enabled = next >= 0.7;
        this.updateRendererSize();
      }
      this.frameTime = this.frames = 0;
    }

    // Replay the same input masks at a fixed simulation rate on every display.
    const step = 1 / 60;
    if (this.driving) {
      this.accumulator += Math.min(frame, 0.25);
      while (this.accumulator >= step) {
        this.accumulator -= step;
        if (
          this.options.replay &&
          this.inputs.length >= this.options.replay.length
        ) {
          this.round.time = 0;
          break;
        }
        this.simulate(step);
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
      this.windTime += frame;
      this.palms.update(this.planetGroup, this.windTime, 0);
      this.encounters.update(
        this.planetGroup,
        this.camera,
        this.car,
        this.round,
        0,
      );
    }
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
    const storm = stormAt(this.options.profile.world, this.round.elapsed);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 75 - 65 * storm;
    fog.far = 460 - 250 * storm;
    this.animateCamera(frame);
    this.skyAssets?.position.copy(this.camera.position);
    this.composer.render(frame);
    // The car eases from the camera position, so the shake must not stick.
    this.camera.position.copy(this.steady);
  };

  private animateCamera(frame: number) {
    this.steady.copy(this.camera.position);
    if (this.reduce) return;
    const fov = this.baseFov + (this.car.boost ? 11 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-6 * frame));
      this.camera.updateProjectionMatrix();
    }
    this.pulse *= Math.exp(-4 * frame);
    this.bloom.strength = 0.5 + this.pulse * 0.6;
    this.shake *= Math.exp(-7 * frame);
    if (this.shake < 0.02) return;
    this.camera.translateX((Math.random() - 0.5) * this.shake);
    this.camera.translateY((Math.random() - 0.5) * this.shake);
  }

  private playCues() {
    for (const cue of this.round.cues.splice(0)) {
      this.audio.cue(cue);
      if (cue.kind === "bust" || cue.kind === "burn") this.shake = 4;
      if (cue.kind === "wreck" || cue.kind === "boss") this.shake = 3;
      if (cue.kind === "gold") this.shake = Math.max(this.shake, 1.4);
      if (cue.kind === "level") this.pulse = 1;
    }
  }

  private simulate(step: number) {
    const { replay } = this.options;
    let mask = 0;
    for (let i = 0; i < controls.length; i++) {
      if (replay)
        this.keyState[controls[i]] = !!(replay[this.inputs.length] & (1 << i));
      if (this.keyState[controls[i]]) mask |= 1 << i;
    }
    this.inputs.push(mask);
    const r = this.round;
    r.tick(step);
    if (!r.time) return;
    const dt = r.elapsed < this.slow ? step * 0.42 : step;
    this.car.boost = r.nitro > r.elapsed || r.surgeUntil > r.elapsed;
    this.car.update(dt);
    this.fx.update(this.planetGroup, this.car, r);
    this.windTime += dt;
    const collision = this.encounters.update(
      this.planetGroup,
      this.camera,
      this.car,
      r,
      dt,
    );
    if (!r.time) return;
    const radius =
      r.blast > r.elapsed
        ? 110
        : r.magnet > r.elapsed
          ? 34
          : COLLISION_THRESHOLD;
    const hits = this.palms.update(this.planetGroup, this.windTime, radius);
    if (hits) {
      r.smash(hits, this.palms.gold, this.car.drifting);
      this.encounters.burst(r.elapsed, this.palms.gold ? "gold" : "palm");
      if (hits >= 3) this.shake = Math.max(this.shake, 2);
    }
    if (hits || collision) {
      this.audio.hit(Math.min(1, Math.abs(this.car.speed) / this.car.maxSpeed));
      if (!this.reduce && (this.palms.gold || hits >= 3 || !hits))
        this.slow = r.elapsed + 0.19;
    }
  }

  private publish() {
    const r = this.round;
    const speed = Math.round(Math.abs(this.car.speed) * 60);
    // Ten updates a second keep the gauges smooth without flooding React.
    const key = [
      Math.ceil(r.time),
      Math.floor(r.elapsed * 10),
      r.chain,
      r.event,
      r.cops,
    ].join("/");
    if (key !== this.lastHud) {
      this.lastHud = key;
      const storm = stormAt(this.options.profile.world, r.elapsed);
      this.options.onHud({ ...r.hud(), speed, storm });
    }
  }
}

import * as THREE from "three";
import { PLANET_RADIUS } from "./config";
import type { AirParticles, Drift } from "./air";
import type { DustParticleSystem } from "./dustParticleSystem";
import type { Mirror } from "./mirror";
import { SoilMaker } from "./soil";
import { createPlanetSurface, createSkyDome, type PalmField } from "./environment";
import type { Car } from "./car";
import type { Cinema } from "./cinema";
import { Wear } from "./outfit";
import { scenes, sunOf } from "./scenes";
import { paintSky, skySize, surface } from "./sky";
import type { Tree } from "./trees";
import type { Scenery } from "./visuals";
import type { WorldFx } from "./worldFx";
import type { Rule } from "./worldRules";

const FADE_SECONDS = 2.4;
const GLOW = 1.5;
/** Milliseconds per frame for painting when there is no worker. */
const BUDGET = 3;

const tones = ["ground", "rim", "fog", "plants", "rocks", "dust", "skid", "bark", "leaf"] as const;
type Tones = Record<(typeof tones)[number], THREE.Color>;
export type Palette = Tones & {
  ambient: number;
  palm: number;
  /** Nothing grows here. */
  bare: boolean;
  tree: Tree;
  wear: Wear;
  rule: Rule;
  /** Tints of the film, and the light in the haze. */
  low: THREE.Color;
  high: THREE.Color;
  rays: THREE.Color;
  contrast: number;
  sun: THREE.Vector3;
  wet: number;
  drift?: Drift;
};

/** The colour alone, as strong in every place. */
function tint(color: THREE.Color, strength: number) {
  const light = color.r * 0.3 + color.g * 0.59 + color.b * 0.11 + 0.02;
  return color.clone().multiplyScalar(1 / light).lerp(new THREE.Color(1, 1, 1), 1 - strength);
}

function paletteOf(index: number): Palette {
  const scene = scenes[index];
  const colors = Object.fromEntries(
    tones.map((tone) => [tone, new THREE.Color(scene[tone])]),
  ) as Tones;
  // Where nothing grows, plants fade into the ground before they are hidden.
  if (!scene.plants) colors.plants.copy(colors.ground);
  const { ambient, palm, tree, rule, air } = scene;
  const wear = new Wear(scene.outfit);
  return {
    ...colors,
    ambient,
    palm,
    tree,
    wear,
    rule,
    bare: !scene.plants,
    low: tint(colors.fog, 1).multiplyScalar(0.016),
    high: tint(colors.rim, 0.1),
    rays: new THREE.Color(air.rays).multiplyScalar(air.shine),
    contrast: air.contrast,
    wet: air.wet,
    drift: air.drift,
    sun: new THREE.Vector3(...sunOf(air)),
  };
}

function skyTexture(image: HTMLCanvasElement | OffscreenCanvas) {
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  // Painted upside down already, and never small enough to need mipmaps.
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function startWorker() {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined")
    return;
  try {
    return new Worker(new URL("./sky.worker.ts", import.meta.url), {
      type: "module",
    });
  } catch {
    return;
  }
}

interface View {
  index: number;
  colors: Palette;
  dome: ReturnType<typeof createSkyDome>;
  light: THREE.WebGLRenderTarget;
  soil: THREE.WebGLRenderTarget;
}
interface Pending {
  index: number;
  /** Only used without a worker. */
  paint?: Generator<undefined>;
  canvas?: HTMLCanvasElement | OffscreenCanvas;
  strips?: ImageBitmap[];
  shaped?: boolean;
  /** How many strips the texture already holds. */
  filled: number;
  map?: THREE.Texture;
  view?: View;
}

/**
 * Sky, light and colours. Gets the two next places ready while the player
 * drives, then shows them behind the portals or fades to the chosen one.
 */
export class Backdrop {
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly soils: SoilMaker;
  /** How wet the ground around the car is, for the mirror. */
  wet = 0;
  readonly ground: ReturnType<typeof createPlanetSurface>;
  private readonly sky: THREE.HemisphereLight;
  private readonly mixed: Palette;
  private view: View;
  /** Only while fading. */
  private next?: View;
  /** Places that wait behind the portals. */
  private readonly ready = new Map<number, View>();
  private pending?: Pending;
  /** Chosen before it was ready. */
  private late?: number;
  private fade = 0;
  private worker = startWorker();
  /** Skies not in use. Three take turns, as making one stalls the game. */
  private readonly spare: THREE.Texture[] = [];
  private readonly kept = new Map<string, THREE.Material>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly rim: THREE.DirectionalLight,
    private readonly parts: {
      planet: THREE.Group;
      palms: PalmField;
      scenery: Scenery;
      dust: DustParticleSystem;
      car: Car;
      fx: WorldFx;
      cinema: Cinema;
      mirror: Mirror;
      air: AirParticles;
    },
    start: number,
    /** Phones get a smaller sky and fewer details in the portal. */
    private readonly light: boolean,
  ) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.mixed = paletteOf(start);
    this.soils = new SoilMaker(renderer, light ? 512 : 1024);
    this.sky = new THREE.HemisphereLight(0x9db9ff);
    this.sky.position.set(0, 0, 1);
    scene.add(this.sky);

    if (this.worker) {
      this.worker.onmessage = ({ data }) => {
        const strips: ImageBitmap[] = data.strips;
        if (this.pending?.index === data.index && !this.pending!.strips)
          this.pending!.strips = strips;
        else strips.forEach((strip) => strip.close());
      };
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = undefined;
        this.drop();
      };
    }
    const { canvas, ctx } = surface(...skySize(light));
    for (const _ of paintSky(ctx, start, light)) void _;
    this.view = this.build(start, skyTexture(canvas));
    this.ground = createPlanetSurface(
      scenes[start].ground,
      this.view.soil.texture,
      parts.mirror.uniforms,
    );
    parts.planet.add(this.ground);
    if (this.worker)
      for (let i = 0; i < 2; i++) {
        const sky = skyTexture(canvas);
        renderer.initTexture(sky);
        this.spare.push(sky);
      }
    this.layer(this.view, 0, 1);
    scene.add(this.view.dome);
    scene.environment = this.view.light.texture;
    scene.environmentIntensity = GLOW;
    this.apply(this.view.colors);
    this.wet = this.view.colors.wet;
  }

  /** Whether a place can be shown behind a portal. */
  has(place: number) {
    return this.ready.has(place);
  }

  /** `soon` are the places to get ready. */
  update(frame: number, soon: number[], camera: THREE.Vector3) {
    if (this.next) this.blend(frame);
    else if (this.late !== undefined) {
      if (this.prepare(this.late)) {
        const view = this.pending!.view!;
        this.pending = this.late = undefined;
        this.scene.add(view.dome);
        this.begin(view);
      }
    } else {
      const missing = soon.find((place) => !this.ready.has(place));
      if (missing !== undefined && this.prepare(missing)) this.store();
    }
    this.view.dome.position.copy(camera);
    this.next?.dome.position.copy(camera);
    for (const { dome } of this.ready.values()) dome.position.copy(camera);
  }

  private store() {
    const view = this.pending!.view!;
    this.pending = undefined;
    this.layer(view, 0, 1);
    view.dome.visible = false;
    this.scene.add(view.dome);
    this.ready.set(view.index, view);
  }

  /** Does a little work per call, and is true once the view is ready. */
  private prepare(index: number) {
    if (this.pending?.index !== index) {
      this.drop();
      this.pending = { index, filled: 0 };
      if (this.worker) this.worker.postMessage({ index, light: this.light });
      else {
        const { canvas, ctx } = surface(...skySize(this.light));
        this.pending.paint = paintSky(ctx, index, this.light);
        this.pending.canvas = canvas;
      }
    }
    const { pending } = this;
    if (!pending || pending.view) return !!pending;
    // Uploading, trees and lighting each get a frame of their own.
    if (pending.map && !pending.strips) {
      if (!pending.shaped) {
        this.parts.palms.shape(scenes[index].tree);
        pending.shaped = true;
        return false;
      }
      pending.view = this.build(index, pending.map);
      return true;
    }
    if (pending.strips) {
      this.fill(pending);
      return false;
    }
    const end = performance.now() + BUDGET;
    while (pending.paint && performance.now() < end)
      if (pending.paint.next().done) pending.paint = undefined;
    if (pending.paint || !pending.canvas) return false;
    pending.map = skyTexture(pending.canvas);
    this.renderer.initTexture(pending.map);
    return false;
  }

  /** Hands one strip of the sky to the GPU. */
  private fill(pending: Pending) {
    const strips = pending.strips!;
    pending.map ??= this.spare.pop() ?? this.blank();
    const strip = strips[pending.filled];
    // copyTextureToTexture() would do, but it waits for the GPU and stalls.
    const gl = this.renderer.getContext();
    const { __webglTexture: texture } = this.renderer.properties.get(
      pending.map,
    ) as { __webglTexture: WebGLTexture };
    this.renderer.state.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const top = pending.filled++ * strip.height;
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      top,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      strip,
    );
    strip.close();
    if (pending.filled === strips.length) pending.strips = undefined;
  }

  private blank() {
    const sky = skyTexture(surface(...skySize(this.light)).canvas);
    this.renderer.initTexture(sky);
    return sky;
  }

  private build(index: number, map: THREE.Texture): View {
    const { moon, air } = scenes[index];
    const colors = paletteOf(index);
    const halo = colors.rays.clone().multiplyScalar(moon ? 1.2 : 2);
    const dome = createSkyDome(map, moon, colors.sun, halo);
    const surroundings = new THREE.Scene();
    surroundings.add(dome);
    dome.userData.gain.value = 0.9;
    const light = this.pmrem.fromScene(surroundings, 0, 1, PLANET_RADIUS * 6);
    dome.userData.gain.value = 0;
    surroundings.remove(dome);
    const soil = this.soils.make(air.soil, air.wet);
    return { index, dome, light, colors, soil };
  }

  /**
   * Switches the whole scene to a place behind a portal, or back, within a
   * frame. Reflections stay, as changing them makes every shiny material
   * start over.
   */
  dress(place?: number) {
    const view = (place !== undefined && this.ready.get(place)) || this.view;
    this.view.dome.visible = view === this.view;
    view.dome.visible = true;
    if (view === this.view)
      for (const { dome } of this.ready.values()) dome.visible = false;
    if (this.light) this.parts.scenery.visible = view === this.view;
    this.apply(view.colors);
    this.tread(view);
  }

  /** Puts the pattern of a place on the ground. */
  private tread({ soil }: View) {
    this.ground.material.bumpMap = soil.texture;
    this.ground.material.roughnessMap = soil.texture;
  }

  /** The car is through a portal, or fades into the place. */
  cross(place: number, fade: boolean) {
    // A fade that is still going on ends here.
    if (this.next) this.settle(this.next);
    const view = this.ready.get(place);
    this.ready.delete(place);
    for (const other of this.ready.values()) {
      this.scene.remove(other.dome);
      this.free(other);
    }
    this.ready.clear();
    if (!view) {
      this.late = place;
      return;
    }
    view.dome.visible = true;
    if (fade) return this.begin(view);
    this.view.dome.visible = false;
    this.parts.scenery.visible = true;
    this.scene.environment = view.light.texture;
    this.apply(view.colors);
    this.settle(view);
  }

  private begin(view: View) {
    this.next = view;
    this.fade = 0;
    this.layer(this.view, -2, 1);
    this.layer(view, 0, 0);
  }

  private settle(view: View) {
    this.scene.remove(this.view.dome);
    this.free(this.view);
    this.view = view;
    this.tread(view);
    this.wet = view.colors.wet;
    this.next = undefined;
    this.layer(view, 0, 1);
    this.scene.environment = view.light.texture;
    this.scene.environmentIntensity = GLOW;
    this.parts.palms.keep(view.colors.tree);
  }

  private blend(frame: number) {
    const next = this.next!;
    this.fade = Math.min(1, this.fade + Math.min(frame, 0.05) / FADE_SECONDS);
    const t = this.fade * this.fade * (3 - 2 * this.fade);
    const from = this.view.colors;
    const to = next.colors;
    for (const tone of tones)
      this.mixed[tone].lerpColors(from[tone], to[tone], t);
    this.mixed.ambient = THREE.MathUtils.lerp(from.ambient, to.ambient, t);
    this.mixed.palm = THREE.MathUtils.lerp(from.palm, to.palm, t);
    this.mixed.wear.lerp(from.wear, to.wear, t);
    for (const tone of ["low", "high", "rays"] as const)
      this.mixed[tone].lerpColors(from[tone], to[tone], t);
    this.mixed.contrast = THREE.MathUtils.lerp(from.contrast, to.contrast, t);
    this.mixed.sun.lerpVectors(from.sun, to.sun, t).normalize();
    this.mixed.bare = t < 1 ? from.bare && to.bare : to.bare;
    this.mixed.tree = t < 0.5 ? from.tree : to.tree;
    // The car already drives by the new rule.
    this.mixed.rule = to.rule;
    this.layer(next, 0, t);
    // Reflections cannot be mixed, so they dim, swap and come back.
    this.scene.environmentIntensity = GLOW * (0.25 + 0.75 * Math.abs(1 - 2 * t));
    if (t >= 0.5) {
      this.scene.environment = next.light.texture;
      this.tread(next);
    }
    this.mixed.drift = t < 0.5 ? from.drift : to.drift;
    this.apply(this.mixed);
    if (this.fade === 1) this.settle(next);
  }

  private apply(colors: Palette) {
    const { parts } = this;
    (this.scene.fog as THREE.Fog).color.copy(colors.fog);
    this.ground.material.color.copy(colors.ground);
    this.rim.color.copy(colors.rim);
    this.sky.groundColor.copy(colors.rim);
    this.sky.intensity = colors.ambient;
    parts.palms.light(colors.palm, colors.ambient);
    parts.palms.plant(colors.tree);
    parts.scenery.recolor(colors);
    parts.car.dress(colors.wear);
    parts.fx.show(colors.rule);
    parts.dust.points.material.uniforms.uColor.value.copy(colors.dust);
    const { film, rays, sun } = parts.cinema;
    film.low.copy(colors.low);
    film.high.copy(colors.high);
    film.contrast = colors.contrast;
    rays.copy(colors.rays);
    sun.copy(colors.sun);
    parts.air.fill(colors.drift);
  }

  private layer({ dome }: View, order: number, opacity: number) {
    dome.renderOrder = order - 2;
    dome.material.opacity = opacity;
    for (const moon of dome.children as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.Material
    >[]) {
      moon.renderOrder = order - 1;
      moon.material.opacity = opacity;
    }
  }

  private free({ dome, light, soil }: View) {
    soil.dispose();
    dome.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      if (object !== dome) object.material.map?.dispose();
      // The first sky and moon stay, or their shaders would be built again
      // for every place.
      const kind = object === dome ? "dome" : "moon";
      if (this.kept.has(kind)) object.material.dispose();
      else this.kept.set(kind, object.material);
    });
    light.dispose();
    this.recycle(dome.material.map!);
  }

  private recycle(map: THREE.Texture) {
    if (this.worker && this.spare.length < 2) this.spare.push(map);
    else map.dispose();
  }

  private drop() {
    if (this.pending?.view) this.free(this.pending.view);
    else {
      if (this.pending?.map) this.recycle(this.pending.map);
      this.pending?.strips?.forEach((strip) => strip.close());
    }
    this.pending = undefined;
  }

  dispose() {
    this.drop();
    this.free(this.view);
    if (this.next) this.free(this.next);
    for (const view of this.ready.values()) this.free(view);
    this.spare.forEach((sky) => sky.dispose());
    this.kept.forEach((material) => material.dispose());
    this.pmrem.dispose();
    this.soils.dispose();
    this.worker?.terminate();
  }
}

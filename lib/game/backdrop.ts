import * as THREE from "three";
import { PLANET_RADIUS } from "./config";
import type { DustParticleSystem } from "./dustParticleSystem";
import { createPlanetSurface, createSkyDome, type PalmField } from "./environment";
import type { Car } from "./car";
import { Wear } from "./outfit";
import { scenes } from "./scenes";
import { paintSky, skySize, surface } from "./sky";
import type { Tree } from "./trees";
import type { Scenery } from "./visuals";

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
};

function paletteOf(index: number): Palette {
  const scene = scenes[index];
  const colors = Object.fromEntries(
    tones.map((tone) => [tone, new THREE.Color(scene[tone])]),
  ) as Tones;
  // Where nothing grows, plants fade into the ground before they are hidden.
  if (!scene.plants) colors.plants.copy(colors.ground);
  const { ambient, palm, tree } = scene;
  const wear = new Wear(scene.outfit);
  return { ...colors, ambient, palm, tree, wear, bare: !scene.plants };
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
 * Sky, light and colours. Gets the next place ready while the player drives,
 * then shows it behind a portal or fades to it.
 */
export class Backdrop {
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly ground: ReturnType<typeof createPlanetSurface>;
  private readonly sky: THREE.HemisphereLight;
  private readonly mixed: Palette;
  private view: View;
  private next?: View;
  private pending?: Pending;
  private fade = 0;
  /** The next place is ready and waits behind a portal. */
  waiting = false;
  private worker = startWorker();
  /** The sky not on screen. Two take turns, as making one stalls the game. */
  private spare?: THREE.Texture;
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
    },
    start: number,
    /** Phones get a smaller sky and fewer details in the portal. */
    private readonly light: boolean,
  ) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.mixed = paletteOf(start);
    this.ground = createPlanetSurface(scenes[start].ground);
    parts.planet.add(this.ground);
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
    if (this.worker) {
      this.spare = skyTexture(canvas);
      renderer.initTexture(this.spare);
    }
    this.layer(this.view, 0, 1);
    scene.add(this.view.dome);
    scene.environment = this.view.light.texture;
    scene.environmentIntensity = GLOW;
    this.apply(this.view.colors);
  }

  /** The place around the car. A fade counts from its start. */
  get place() {
    return this.next && !this.waiting ? this.next.index : this.view.index;
  }
  /** The place behind the portal. */
  get beyond() {
    return (this.next ?? this.view).index;
  }

  /** `want` is the place to show now and `soon` the one to get ready. */
  update(
    frame: number,
    want: number,
    soon: number,
    camera: THREE.Vector3,
    portal: boolean,
  ) {
    if (this.waiting) {
      // The portal decides when to go on.
    } else if (this.next) this.blend(frame);
    else if (want !== this.view.index) {
      if (this.prepare(want)) this.begin(portal);
    } else this.prepare(soon);
    this.view.dome.position.copy(camera);
    this.next?.dome.position.copy(camera);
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
    pending.map ??= this.spare!;
    this.spare = undefined;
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

  private build(index: number, map: THREE.Texture): View {
    const dome = createSkyDome(map, scenes[index].moon);
    const surroundings = new THREE.Scene();
    surroundings.add(dome);
    const light = this.pmrem.fromScene(surroundings, 0, 1, PLANET_RADIUS * 6);
    surroundings.remove(dome);
    return { index, dome, light, colors: paletteOf(index) };
  }

  private begin(portal: boolean) {
    this.next = this.pending!.view!;
    this.pending = undefined;
    this.waiting = portal;
    this.scene.add(this.next.dome);
    if (portal) {
      this.layer(this.next, 0, 1);
      this.next.dome.visible = false;
      return;
    }
    this.fade = 0;
    this.layer(this.view, -2, 1);
    this.layer(this.next, 0, 0);
  }

  /**
   * Switches the whole scene to the next place, or back, within a frame.
   * Reflections stay, as changing them makes every shiny material start over.
   */
  dress(next: boolean) {
    const view = next ? this.next! : this.view;
    this.view.dome.visible = !next;
    if (this.next) this.next.dome.visible = next;
    if (this.light) this.parts.scenery.visible = !next;
    this.apply(view.colors);
  }

  /** The car is through the portal. */
  cross() {
    this.dress(true);
    this.parts.scenery.visible = true;
    this.scene.environment = this.next!.light.texture;
    this.settle();
  }

  private settle() {
    this.scene.remove(this.view.dome);
    this.free(this.view);
    this.view = this.next!;
    this.next = undefined;
    this.parts.palms.keep(this.view.colors.tree);
    this.waiting = false;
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
    this.mixed.bare = t < 1 ? from.bare && to.bare : to.bare;
    this.mixed.tree = t < 0.5 ? from.tree : to.tree;
    this.layer(next, 0, t);
    // Reflections cannot be mixed, so they dim, swap and come back.
    this.scene.environmentIntensity = GLOW * (0.25 + 0.75 * Math.abs(1 - 2 * t));
    if (t >= 0.5) this.scene.environment = next.light.texture;
    this.apply(this.mixed);
    if (this.fade === 1) this.settle();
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
    parts.dust.points.material.uniforms.uColor.value.copy(colors.dust);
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

  private free({ dome, light }: View) {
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
    if (this.worker && !this.spare) this.spare = map;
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
    this.spare?.dispose();
    this.kept.forEach((material) => material.dispose());
    this.pmrem.dispose();
    this.worker?.terminate();
  }
}

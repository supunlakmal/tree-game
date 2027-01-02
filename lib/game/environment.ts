import * as THREE from "three";
import {
  PLANET_RADIUS,
  PLANET_SEGMENTS,
  TREE_COUNT,
} from "./config";
import { createMoonTexture } from "./noise";
import { softLimit } from "./softlight";
import { scenes } from "./scenes";
import { createTree, type Tree } from "./trees";
import { SKY } from "./sky";
import { paintTexture } from "./texture";

/** `soil` comes from the SoilMaker, `mirror` are the uniforms of the Mirror. */
export function createPlanetSurface(
  color: number,
  soil: THREE.Texture,
  mirror: Record<string, { value: unknown }>,
) {
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(
      PLANET_RADIUS,
      PLANET_SEGMENTS * 2,
      PLANET_SEGMENTS,
    ),
    // Low roughness patches read as standing water that mirrors the sky.
    new THREE.MeshStandardMaterial({
      color,
      bumpMap: soil,
      bumpScale: 2,
      roughnessMap: soil,
      roughness: 1,
    }),
  );
  ground.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mirror);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uMirror;
        uniform mat4 uFlip;
        uniform sampler2D tMirror;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `vec4 soil = texture2D(roughnessMap, vRoughnessMapUv);
        // The same pattern far larger hides that it repeats.
        float broad = texture2D(roughnessMap, vRoughnessMapUv * 0.13 + 0.3).b;
        float roughnessFactor = roughness * soil.g;
        diffuseColor.rgb *= soil.b * (0.55 + broad * 0.65);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `if (uMirror > 0.0 && soil.a > 0.02) {
          vec4 twin = uFlip * vec4(-vViewPosition, 1.0);
          vec2 at = twin.xy / twin.w * 0.5 + 0.5 + (normal.xy - nonPerturbedNormal.xy) * 0.06;
          float flatness = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          float k = soil.a * uMirror * (0.12 + 0.68 * flatness * flatness)
            * smoothstep(240.0, 90.0, vViewPosition.z);
          outgoingLight = mix(outgoingLight, texture2D(tMirror, at).rgb, k);
        }
        #include <opaque_fragment>`,
      );
    softLimit(shader, 0.7, "1.15");
  };
  ground.receiveShadow = true;
  return ground;
}

/**
 * `sun` and `halo` add the real strength of the sun, which a painted picture
 * cannot hold. Reflections see far more of it than the eye.
 */
export function createSkyDome(
  map: THREE.Texture,
  hasMoon: boolean,
  sun: THREE.Vector3,
  halo: THREE.Color,
) {
  const geometry = new THREE.SphereGeometry(PLANET_RADIUS * 4, 64, 64);
  // Spend the whole texture on the strip around the horizon.
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setY(
      i,
      1 - ((1 - uv.getY(i)) * SKY.latitude - SKY.top) / (SKY.bottom - SKY.top),
    );
  const dome = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      map,
      side: THREE.BackSide,
      // One sky fades in over another when the place changes.
      transparent: true,
      fog: false,
      depthWrite: false,
    }),
  );
  const light = {
    // Dome space: y is up, -z is left.
    uSun: { value: new THREE.Vector3(sun.x, sun.z, -sun.y) },
    uHalo: { value: halo },
    uGain: { value: 0 },
  };
  dome.userData.gain = light.uGain;
  dome.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWay;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWay = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWay;
        uniform vec3 uSun;
        uniform vec3 uHalo;
        uniform float uGain;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `float near = max(0.0, dot(normalize(vWay), uSun));
        float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        outgoingLight *= 1.0 + uGain * pow(smoothstep(0.4, 1.0, peak), 2.0);
        outgoingLight += uHalo * (pow(near, 24.0) * 0.5 + pow(near, 700.0) * uGain * 30.0);
        #include <opaque_fragment>`,
      );
  };
  dome.rotation.x = Math.PI / 2;
  if (hasMoon) {
    const moon = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 760),
      new THREE.MeshBasicMaterial({
        map: createMoonTexture(),
        color: new THREE.Color(1.25, 1.25, 1.3),
        transparent: true,
        fog: false,
        depthWrite: false,
      }),
    );
    // Dome space: x is ahead, y is up, -z is left.
    moon.position.set(3400, 1330, -1250);
    moon.lookAt(0, 0, 0);
    moon.renderOrder = -1;
    dome.renderOrder = -2;
    dome.add(moon);
  }
  return dome;
}

const up = new THREE.Vector3(0, 0, 1);
const windAxis = new THREE.Vector3(-1, 0, 0);
const wind = new THREE.Vector3();
const side = new THREE.Vector3();
const basis = new THREE.Matrix4();
/** Stiff trees sway less than palms. */
const bends: Partial<Record<Tree, number>> = {
  cactus: 0.12,
  crystal: 0,
  burnt: 0.15,
  neon: 0.4,
  fir: 0.35,
  snowy: 0.3,
  city: 0.3,
  alien: 0.6,
  candy: 0.15,
  coral: 0.7,
  blossom: 0.5,
  column: 0,
  twisted: 0.25,
  gem: 0,
  cloud: 0.5,
  maple: 0.5,
  antenna: 0.06,
  pine: 0.3,
};

/** How much light shines through the leaves, petals or crystals. */
const glass: Partial<Record<Tree, number>> = {
  palm: 0.6,
  fan: 0.7,
  cactus: 0.12,
  snowy: 0.45,
  crystal: 0.8,
  city: 0.5,
  alien: 0.7,
  fir: 0.35,
  candy: 0.55,
  coral: 0.6,
  blossom: 0.85,
  twisted: 0.2,
  gem: 0.8,
  cloud: 0.5,
  maple: 0.9,
  pine: 0.4,
};

export class PalmField extends THREE.InstancedMesh {
  private falling: {
    tree: THREE.Object3D;
    start: number;
    /** Set when first drawn: where it flies and the axis it tumbles around. */
    fling?: THREE.Vector3;
    axis?: THREE.Vector3;
  }[] = [];
  /** Called once for each palm that was just knocked down. */
  onFall?: (tree: THREE.Object3D, heading: THREE.Vector3) => void;
  private heading = new THREE.Vector3();
  private sight = new THREE.Vector3();
  private offset = new THREE.Vector3();
  private tumble = new THREE.Matrix4();
  /** Still standing. */
  private trees: THREE.Object3D[] = [];
  private all: THREE.Object3D[] = [];
  private rich = false;
  private localDriver = new THREE.Vector3();
  private inverse = new THREE.Quaternion();
  private fallScale = new THREE.Vector3();
  private sway = new THREE.Matrix4();
  private transform = new THREE.Matrix4();

  gold = 0;
  get positions() {
    return this.trees.map((tree) => tree.position);
  }
  private readonly shade = { value: 1 };
  private readonly shine = { value: 1 };
  private readonly through = { value: 0 };
  /** The first ones drawn are those that stand, and need shade at the foot. */
  standing = 0;
  private readonly goldColor = new THREE.Color(4.4, 2.3, 0.22);
  /** Fit the palms to the light of the place. */
  light(palm: number, ambient: number) {
    this.shade.value = palm;
    // Gold has to stand out even in the darkest places.
    this.shine.value = 0.8 / ambient;
  }
  private readonly shapes = new Map<Tree, THREE.BufferGeometry>();
  /** How far the wind bends the trees of this place. */
  private bend = 1;
  /** Builds a kind of tree ahead of time. */
  shape(kind: Tree) {
    const shape = this.shapes.get(kind) ?? createTree(kind);
    this.shapes.set(kind, shape);
    return shape;
  }
  /** Frees every shape but this one. */
  keep(kind: Tree) {
    for (const [other, shape] of this.shapes)
      if (other !== kind) {
        shape.dispose();
        this.shapes.delete(other);
      }
  }
  /** Same trees in the same spots, but another kind. Looks only. */
  plant(kind: Tree) {
    this.geometry = this.shape(kind);
    this.bend = bends[kind] ?? 1;
    this.through.value = glass[kind] ?? 0;
  }
  dispose() {
    this.shapes.forEach((shape) => shape.dispose());
    return super.dispose();
  }
  private colorOf(tree: THREE.Object3D) {
    return tree.userData.gold ? this.goldColor : tree.userData.tint;
  }
  constructor(world: number) {
    super(
      createTree("palm"),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
      TREE_COUNT,
    );
    // Set for the whole field, so a portal can show two places in one frame.
    (this.material as THREE.Material).onBeforeCompile = (shader) => {
      shader.uniforms.uShade = this.shade;
      shader.uniforms.uShine = this.shine;
      shader.uniforms.uThrough = this.through;
      // Light that enters a leaf from behind and leaves it on this side.
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uThrough;")
        .replace(
          "#include <opaque_fragment>",
          `#if NUM_DIR_LIGHTS > 0
          if (uThrough > 0.0) {
            vec3 sun = directionalLights[0].direction;
            float against = clamp(dot(-normalize(vViewPosition), sun), 0.0, 1.0);
            float behind = clamp(-dot(normalize(vNormal) * faceDirection, sun) + 0.2, 0.0, 1.0);
            float leaf = smoothstep(0.03, 0.3, max(diffuseColor.g, diffuseColor.r));
            outgoingLight += diffuseColor.rgb * directionalLights[0].color
              * uThrough * leaf * (against * against * 0.28 + behind * 0.16);
          }
          #endif
          #include <opaque_fragment>`,
        );
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uShade;\nuniform float uShine;",
        )
        .replace(
          "#include <color_vertex>",
          `#include <color_vertex>
          #ifdef USE_INSTANCING_COLOR
            vColor.rgb *= instanceColor.r > 2.0 ? uShine : uShade;
          #endif`,
        );
      // Tubes and lamps, painted brighter than white, may still glow a little.
      softLimit(
        shader,
        0.7,
        "(1.1 + 0.45 * clamp(max(vColor.r, vColor.g) - 1.1, 0.0, 2.0))",
      );
    };
    this.light(scenes[world].palm, scenes[world].ambient);
    this.shapes.set("palm", this.geometry);
    this.castShadow = true;
    this.frustumCulled = false;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    let seed = 1527 + world;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < TREE_COUNT; i++) {
      const tree = new THREE.Object3D();
      const normal = new THREE.Vector3().setFromSphericalCoords(
        1,
        Math.acos(2 * random() - 1),
        random() * 2 * Math.PI,
      );
      tree.userData.golden = i === 1 || (i >= 5 && random() < 0.075);
      // Also gold in places that have twice as many.
      tree.userData.spare = (i * 37) % 13 === 0;
      tree.userData.gold = tree.userData.golden;
      if (i < 5)
        normal
          .set(
            [110, 225, 122, 85, 175][i],
            [0, 0, -63, 59, -112][i],
            PLANET_RADIUS,
          )
          .normalize();
      if (normal.z > 0.998) continue;
      tree.position.copy(normal).multiplyScalar(PLANET_RADIUS);
      // Face downwind, with a little variation from palm to palm.
      wind.crossVectors(windAxis, normal).normalize();
      basis.makeBasis(wind, side.crossVectors(normal, wind), normal);
      tree.quaternion.setFromRotationMatrix(basis);
      tree.rotateZ((random() - 0.5) * 1.1);
      tree.scale.setScalar(0.62 + random() * 0.63);
      tree.updateMatrix();
      // Taken from the position, so the seeded order above stays the same.
      const shade = Math.abs(Math.sin(tree.position.x * 0.37 + i));
      tree.userData.tint = new THREE.Color(
        0.82 + shade * 0.38,
        0.86 + shade * 0.22,
        0.82 + (1 - shade) * 0.24,
      );
      this.trees.push(tree);
    }
    this.all = [...this.trees];
  }

  /** Doubles the gold trees, or not. */
  enrich(rich: boolean) {
    if (rich === this.rich) return;
    this.rich = rich;
    for (const { userData } of this.all)
      userData.gold = userData.golden || (rich && userData.spare);
  }

  /** A new place has all its trees again, but none pops up next to the car. */
  regrow(driver: THREE.Vector3) {
    const standing = new Set(this.trees);
    this.trees = this.all.filter(
      (tree) =>
        standing.has(tree) ||
        tree.position.distanceToSquared(driver) > 200 * 200,
    );
    const back = new Set(this.trees);
    this.falling = this.falling.filter(({ tree }) => !back.has(tree));
  }

  /** Knock down palms within reach. Runs every simulation step. */
  collide(planet: THREE.Group, time: number, radius: number) {
    // Transform the driver once, keeping all tree positions in planet space.
    this.localDriver
      .copy(up)
      .multiplyScalar(PLANET_RADIUS)
      .applyQuaternion(this.inverse.copy(planet.quaternion).invert());
    this.gold = 0;
    let hits = 0;
    for (let i = this.trees.length - 1; i >= 0; i--) {
      const tree = this.trees[i];
      if (tree.position.distanceToSquared(this.localDriver) >= radius ** 2)
        continue;
      this.falling.push({ tree, start: time });
      this.trees.splice(i, 1);
      if (tree.userData.gold) this.gold++;
      hits++;
    }
    return hits;
  }

  /** Place the visible palms. Runs once per drawn frame. */
  draw(
    planet: THREE.Group,
    time: number,
    angle: number,
    camera: THREE.Camera,
  ) {
    this.localDriver
      .copy(up)
      .multiplyScalar(PLANET_RADIUS)
      .applyQuaternion(this.inverse.copy(planet.quaternion).invert());
    this.heading
      .set(Math.cos(angle), -Math.sin(angle), 0)
      .applyQuaternion(this.inverse);
    camera.getWorldDirection(this.sight).applyQuaternion(this.inverse);
    this.count = 0;
    for (const tree of this.trees) {
      const away = tree.position.distanceToSquared(this.localDriver);
      if (away > 515 * 515) continue;
      // Behind the camera, only trees near enough to cast a shadow into view.
      if (
        away > 170 * 170 &&
        this.offset.subVectors(tree.position, this.localDriver).dot(this.sight) <
          -60
      )
        continue;
      const phase = time * 1.5 + tree.position.x * 0.02;
      this.sway.makeRotationY(
        (0.05 + 0.045 * Math.sin(phase) + 0.018 * Math.sin(phase * 3.7)) *
          this.bend,
      );
      this.setColorAt(this.count, this.colorOf(tree));
      this.setMatrixAt(
        this.count++,
        this.transform.multiplyMatrices(tree.matrix, this.sway),
      );
    }
    this.standing = this.count;
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const fall = this.falling[i];
      const { tree, start } = fall;
      const seconds = time - start;
      const t = seconds / 1.05;
      if (t >= 1) {
        this.falling.splice(i, 1);
        continue;
      }
      if (!fall.fling) {
        // Thrown forward and out to the side it was hit on.
        this.offset.subVectors(tree.position, this.localDriver);
        const normal = tree.position.clone().normalize();
        const right = new THREE.Vector3().crossVectors(this.heading, normal);
        const way = this.offset.dot(right) < 0 ? -1 : 1;
        fall.fling = this.heading
          .clone()
          .multiplyScalar(this.offset.dot(this.heading) < -8 ? -0.6 : 1)
          .addScaledVector(right, way * 0.75)
          .applyQuaternion(tree.quaternion.clone().invert());
        fall.axis = new THREE.Vector3(0, 0, 1).cross(fall.fling).normalize();
        this.onFall?.(tree, this.heading);
      }
      const shrink = Math.min(1, (1 - t) * 3.2);
      this.sway
        .makeTranslation(
          fall.fling.x * 78 * seconds,
          fall.fling.y * 78 * seconds,
          Math.max(0, 30 * seconds - 42 * seconds * seconds),
        )
        .multiply(
          this.tumble.makeRotationAxis(fall.axis!, Math.min(1.5, seconds * 2.9)),
        )
        .scale(this.fallScale.setScalar(shrink));
      this.setColorAt(this.count, this.colorOf(tree));
      this.setMatrixAt(
        this.count++,
        this.transform.multiplyMatrices(tree.matrix, this.sway),
      );
    }
    this.instanceMatrix.needsUpdate = true;
    if (this.instanceColor) this.instanceColor.needsUpdate = true;
  }
}

/** Soft dark patch at the foot of every tree. */
export class TreeShade extends THREE.InstancedMesh<
  THREE.PlaneGeometry,
  THREE.MeshBasicMaterial
> {
  constructor(private readonly trees: PalmField) {
    super(
      new THREE.PlaneGeometry(30, 30).translate(0, 0, 0.9),
      new THREE.MeshBasicMaterial({
        color: 0,
        map: paintTexture(64, 64, (c) => {
          const soft = c.createRadialGradient(32, 32, 3, 32, 32, 32);
          soft.addColorStop(0, "#000");
          soft.addColorStop(0.35, "#0008");
          soft.addColorStop(1, "#0000");
          c.fillStyle = soft;
          c.fillRect(0, 0, 64, 64);
        }),
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
      0,
    );
    // Moves with the trees at no extra cost.
    this.instanceMatrix = trees.instanceMatrix;
    this.frustumCulled = false;
  }
  update() {
    this.count = this.trees.standing;
  }
}

import * as THREE from "three";
import {
  PLANET_RADIUS,
  PLANET_SEGMENTS,
  TREE_COUNT,
} from "./config";
import {
  createGroundMaps,
  createMoonTexture,
} from "./noise";
import { softLimit } from "./softlight";
import { scenes } from "./scenes";
import { createTree, type Tree } from "./trees";
import { SKY } from "./sky";

export function createPlanetSurface(color: number) {
  const { shade, surface } = createGroundMaps();
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(
      PLANET_RADIUS,
      PLANET_SEGMENTS * 2,
      PLANET_SEGMENTS,
    ),
    // Low roughness patches read as standing water that mirrors the sky.
    new THREE.MeshStandardMaterial({
      color,
      map: shade,
      bumpMap: surface,
      bumpScale: 1.6,
      roughnessMap: surface,
      roughness: 1,
    }),
  );
  ground.material.onBeforeCompile = (shader) =>
    softLimit(shader, 0.8, "1.45");
  ground.receiveShadow = true;
  return ground;
}

export function createSkyDome(map: THREE.Texture, hasMoon: boolean) {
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

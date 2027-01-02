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
import { scenes } from "./scenes";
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

// A slim curved trunk and feathered fronds, all swept downwind along +x.
function palmGeometry() {
  const vertices: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  function triangle(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: number,
    /** Colour of the last corner, for leaves that fade towards the tip. */
    end = color,
  ) {
    for (const p of [a, b, c]) {
      tint.set(p === c ? end : color);
      vertices.push(p.x, p.y, p.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const lean = (t: number) => 9 * t * t;
  function trunk(i: number, j: number) {
    const t = i / 12;
    // Old leaf scars leave a ridge at every second ring; the foot is swollen.
    const r = 1.7 - t * 0.9 + (i % 2) * 0.2 + (i ? 0 : 0.85);
    const angle = (j * Math.PI) / 4;
    return new THREE.Vector3(
      r * Math.cos(angle) + lean(t),
      r * Math.sin(angle),
      t * 44 - 1.5,
    );
  }
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 8; j++) {
      const a = trunk(i, j);
      const c = trunk(i + 1, j + 1);
      const shades = i % 2 ? [0x8a6a53, 0x755643] : [0x543c2f, 0x4a342a];
      const bark = i < 1 ? 0x3d2c24 : shades[j % 2];
      triangle(a, trunk(i, j + 1), c, bark);
      triangle(a, c, trunk(i + 1, j), bark);
    }

  const crown = new THREE.Vector3(lean(1), 0, 42);
  const steps = 15;
  const spine = new THREE.Vector3();
  const next = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const across = new THREE.Vector3();
  for (let i = 0; i < 17; i++) {
    const angle = i * 2.4;
    const reach = 23 - (i % 4) * 1.8;
    // The oldest fronds hang lowest and have dried out.
    const dry = i < 4;
    const rise = dry ? i * 0.9 - 2 : 4 + i * 1.05;
    const facing = Math.cos(angle);
    // Upwind fronds are blown back over the crown; downwind ones stretch out.
    const point = (t: number, target: THREE.Vector3) =>
      target.set(
        crown.x + facing * reach * t * (1 - 0.35 * t) + 15 * t * t,
        crown.y + Math.sin(angle) * reach * t * (1 - 0.3 * t),
        crown.z + rise * t - (13 + rise * 0.35) * t * t,
      );
    const color = dry
      ? [0x7d6238, 0x8a6b3c, 0x6b5530, 0x75683a][i]
      : [0x35603f, 0x467044, 0x5d7d45, 0x2f5639][i % 4];
    const tipColor = dry ? 0xa5854f : [0x5f8a4c, 0x7b9450, 0x93a056, 0x527d48][i % 4];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      point(t, spine);
      point((j + 1) / steps, next);
      tangent.subVectors(next, spine);
      const gap = tangent.length();
      tangent.normalize();
      across.set(-tangent.y, tangent.x, 0).normalize();
      const length = 8.6 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.13));
      for (const side of [-1, 1]) {
        const tip = spine
          .clone()
          .addScaledVector(across, side * length * 0.62)
          .addScaledVector(tangent, length * 0.62);
        tip.x += length * 0.26;
        tip.z -= length * 0.44;
        const root = spine.clone().addScaledVector(tangent, gap * 1.15);
        triangle(spine.clone(), root, tip, color, tipColor);
      }
      const rib = new THREE.Vector3(0, 0, 0.3 * (1 - t));
      triangle(
        spine.clone().sub(rib),
        next.clone(),
        spine.clone().add(rib),
        0x59623e,
      );
    }
  }
  // Coconuts tucked under the crown.
  for (let i = 0; i < 4; i++) {
    const nut = new THREE.OctahedronGeometry(1.15, 0);
    nut.translate(
      crown.x + Math.cos(i * 1.7) * 1.7,
      Math.sin(i * 1.7) * 1.7,
      crown.z - 1.4 - (i % 2) * 0.7,
    );
    const { position } = nut.attributes;
    const corner = (k: number) =>
      new THREE.Vector3().fromBufferAttribute(position, k);
    for (let k = 0; k < position.count; k += 3)
      triangle(corner(k), corner(k + 1), corner(k + 2), 0x5b3a22, 0x7a4f2c);
    nut.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  // Round off the trunk, whose triangles come first.
  const { normal, position } = geometry.attributes;
  const radial = new THREE.Vector3();
  for (let i = 0; i < 12 * 8 * 6; i++) {
    const t = (position.getZ(i) + 1.5) / 44;
    radial.set(position.getX(i) - lean(t), position.getY(i), 0).normalize();
    normal.setXYZ(i, radial.x, radial.y, radial.z);
  }
  return geometry;
}

const up = new THREE.Vector3(0, 0, 1);
const windAxis = new THREE.Vector3(-1, 0, 0);
const wind = new THREE.Vector3();
const side = new THREE.Vector3();
const basis = new THREE.Matrix4();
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
  private offset = new THREE.Vector3();
  private tumble = new THREE.Matrix4();
  private trees: THREE.Object3D[] = [];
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
  private readonly goldColor = new THREE.Color(9, 4.2, 0.35);
  /** Fit the palms to the light of the place. */
  light(palm: number, ambient: number) {
    this.shade.value = palm;
    // Gold has to stand out even in the darkest places.
    this.shine.value = 0.8 / ambient;
  }
  private colorOf(tree: THREE.Object3D) {
    return tree.userData.gold ? this.goldColor : tree.userData.tint;
  }
  constructor(world: number) {
    super(
      palmGeometry(),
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
    };
    this.light(scenes[world].palm, scenes[world].ambient);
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
      tree.userData.gold = i === 1 || (i >= 5 && random() < 0.075);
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
  draw(planet: THREE.Group, time: number, angle = 0) {
    this.localDriver
      .copy(up)
      .multiplyScalar(PLANET_RADIUS)
      .applyQuaternion(this.inverse.copy(planet.quaternion).invert());
    this.heading
      .set(Math.cos(angle), -Math.sin(angle), 0)
      .applyQuaternion(this.inverse);
    this.count = 0;
    for (const tree of this.trees) {
      if (tree.position.distanceToSquared(this.localDriver) > 515 * 515)
        continue;
      const phase = time * 1.5 + tree.position.x * 0.02;
      this.sway.makeRotationY(
        0.05 + 0.045 * Math.sin(phase) + 0.018 * Math.sin(phase * 3.7),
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

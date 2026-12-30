import * as THREE from "three";
import {
  COLLISION_THRESHOLD,
  PLANET_RADIUS,
  PLANET_SEGMENTS,
  TREE_COUNT,
} from "./config";
import { createNightSkyTexture, createNoiseMap } from "./noise";

export function createPlanetSurface(color: number) {
  const noise = createNoiseMap();
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(
      PLANET_RADIUS,
      PLANET_SEGMENTS * 2,
      PLANET_SEGMENTS,
    ),
    new THREE.MeshPhongMaterial({
      color,
      map: noise,
      bumpMap: noise,
      bumpScale: 0.22,
      specular: 0x382635,
      shininess: 18,
    }),
  );
  ground.receiveShadow = true;
  return ground;
}

export function createSkyDome(world: number) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(PLANET_RADIUS * 4, 64, 32),
    new THREE.MeshBasicMaterial({
      map: createNightSkyTexture(world),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  dome.rotation.x = Math.PI / 2;
  return dome;
}

// Build one curved, ringed trunk and a canopy of arching, serrated fronds.
function palmGeometry() {
  const vertices: number[] = [],
    colors: number[] = [];
  function triangle(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: number,
  ) {
    const tint = new THREE.Color(color);
    for (const p of [a, b, c]) {
      vertices.push(p.x, p.y, p.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  function trunk(i: number, j: number) {
    const r = 2.3 - i * 0.08,
      t = (j * Math.PI) / 4;
    return new THREE.Vector3(
      r * Math.cos(t) + (i * i) / 32,
      r * Math.sin(t),
      i * 3 - 1,
    );
  }
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 8; j++) {
      const a = trunk(i, j),
        b = trunk(i, j + 1),
        c = trunk(i + 1, j + 1),
        d = trunk(i + 1, j);
      triangle(a, b, c, 0x99674e);
      triangle(a, c, d, 0x694738);
    }
  for (let i = 0; i < 17; i++) {
    const angle = i * 2.4,
      reach = 21 - i * 0.53;
    const leaf = (t: number, side: number) => {
      const width = side * Math.sin(t * Math.PI) * 3.4;
      return new THREE.Vector3(
        6 + Math.cos(angle) * reach * t - Math.sin(angle) * width,
        Math.sin(angle) * reach * t + Math.cos(angle) * width,
        41 +
          (20 + i * 0.75) * t -
          (34 - i * 1.4) * t * t -
          Math.abs(width) * 0.7,
      );
    };
    for (let j = 0; j < 12; j++)
      for (const side of [-1, 1]) {
        const t = j / 12,
          u = (j + 1) / 12;
        const a = leaf(t, 0),
          b = leaf(u, 0),
          c = leaf(u + 0.04, side),
          d = leaf(t + 0.07, side);
        const color = [0x346348, 0x568252, 0x749054, 0x305544][i % 4];
        triangle(a, b, c, color);
        triangle(a, c, d, color);
      }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const up = new THREE.Vector3(0, 0, 1);
export class PalmField extends THREE.InstancedMesh {
  private falling: { tree: THREE.Object3D; start: number }[] = [];
  private trees: THREE.Object3D[] = [];
  private localDriver = new THREE.Vector3();
  private inverse = new THREE.Quaternion();
  private fallScale = new THREE.Vector3();
  private sway = new THREE.Matrix4();
  private transform = new THREE.Matrix4();

  gold = 0;
  private normalColor = new THREE.Color(0xffffff);
  private goldColor = new THREE.Color(7, 3, 0.08);
  constructor(world: number) {
    super(
      palmGeometry(),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
      TREE_COUNT,
    );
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
      tree.quaternion.setFromUnitVectors(up, normal);
      tree.rotateZ(random() * Math.PI * 2);
      tree.scale.setScalar(0.62 + random() * 0.63);
      tree.updateMatrix();
      this.trees.push(tree);
    }
  }

  update(planet: THREE.Group, time: number, radius = COLLISION_THRESHOLD) {
    // Transform the driver once, keeping all tree positions in planet space.
    this.localDriver
      .copy(up)
      .multiplyScalar(PLANET_RADIUS)
      .applyQuaternion(this.inverse.copy(planet.quaternion).invert());
    this.count = 0;
    this.gold = 0;
    let hits = 0;
    for (let i = this.trees.length - 1; i >= 0; i--) {
      const tree = this.trees[i];
      const distance = tree.position.distanceToSquared(this.localDriver);
      if (distance > 515 * 515) continue;
      if (distance < radius ** 2) {
        this.falling.push({ tree, start: time });
        this.trees.splice(i, 1);
        if (tree.userData.gold) this.gold++;
        hits++;
        continue;
      }
      this.sway.makeRotationY(0.036 * Math.sin(time * 1.6 + tree.position.x));
      this.setColorAt(
        this.count,
        tree.userData.gold ? this.goldColor : this.normalColor,
      );
      this.setMatrixAt(
        this.count++,
        this.transform.multiplyMatrices(tree.matrix, this.sway),
      );
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const { tree, start } = this.falling[i];
      const t = (time - start) / 0.42;
      if (t >= 1) {
        this.falling.splice(i, 1);
        continue;
      }
      this.sway
        .makeRotationY(t * 1.75)
        .scale(this.fallScale.setScalar(1 - t * t));
      this.setColorAt(
        this.count,
        tree.userData.gold ? this.goldColor : this.normalColor,
      );
      this.setMatrixAt(
        this.count++,
        this.transform.multiplyMatrices(tree.matrix, this.sway),
      );
    }
    this.instanceMatrix.needsUpdate = true;
    if (this.instanceColor) this.instanceColor.needsUpdate = true;
    return hits;
  }
}

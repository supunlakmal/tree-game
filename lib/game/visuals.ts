import * as THREE from "three";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { worlds } from "./arcade";
import type { Car } from "./car";
import { PLANET_RADIUS } from "./config";
import { SPOT_RADIUS, spotsFor } from "./worldRules";

// Everything here is decoration. It reads the simulation and never changes it,
// so none of it can alter a score or a replay.

/** Ground cover and dust for each world, in the order of `worlds`. */
const looks = [
  { plants: 0x56713f, rocks: 0x4a3b3c, dust: 0x70483f, skid: 0x050304 },
  { plants: 0x8a4fd0, rocks: 0x4c3a78, dust: 0x6a4a8c, skid: 0x08040f },
  { plants: 0x9c8a4a, rocks: 0xa9764a, dust: 0xc08a58, skid: 0x6b4526 },
  { plants: 0xdcefff, rocks: 0x9fc3e6, dust: 0xcfe4f6, skid: 0x6f93b5 },
  { plants: 0x3a2226, rocks: 0x2a1a1e, dust: 0x5a3834, skid: 0x070304 },
  { plants: 0, rocks: 0x85858f, dust: 0x9a9aa6, skid: 0x3c3c46 },
];

const up = new THREE.Vector3(0, 0, 1);
/** Patch size and how far away patches are still worth drawing. */
const PATCH = 260;
const COVER_RANGE = 330;
const spread = (size: number) => (Math.random() - 0.5) * size;

function tuft() {
  const blades = Array.from({ length: 5 }, (_, i) => {
    const blade = new THREE.BufferGeometry();
    const lean = 0.45 + (i % 3) * 0.3;
    blade.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [0, -0.17, 0, 0, 0.17, 0, lean, 0, 1 - (i % 2) * 0.3],
        3,
      ),
    );
    // Lit like the ground beneath it, so blades do not flicker as you pass.
    blade.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0.3, 0, 1], 3),
    );
    return blade.rotateZ(i * 1.26);
  });
  const merged = mergeGeometries(blades)!;
  blades.forEach((blade) => blade.dispose());
  return merged;
}

/** Small plants and stones. They give the eye something to judge speed by. */
function groundCover(world: number, palms: THREE.Vector3[], amount: number) {
  const group = new THREE.Group();
  const look = looks[world];
  const spots = spotsFor(world, palms).map((s) => new THREE.Vector3(s.x, s.y, s.z));
  const part = new THREE.Object3D();
  // Sorted into patches, so only those near the car are drawn.
  const scatter = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    tint: number,
    size: [number, number],
    sink: number,
  ) => {
    const patches = new Map<string, { at: THREE.Matrix4; tint: THREE.Color }[]>();
    for (let i = 0; i < count; i++) {
      part.position.randomDirection().multiplyScalar(PLANET_RADIUS);
      if (spots.some((s) => s.distanceTo(part.position) < SPOT_RADIUS + 4))
        continue;
      const scale = size[0] + Math.random() ** 2 * size[1];
      part.quaternion.setFromUnitVectors(
        up,
        part.position.clone().normalize(),
      );
      part.rotateZ(Math.random() * Math.PI * 2);
      part.position.setLength(PLANET_RADIUS - scale * sink);
      part.scale.set(scale, scale, scale * (0.7 + Math.random() * 0.6));
      part.updateMatrix();
      const { x, y, z } = part.position;
      const key = [x, y, z].map((v) => Math.round(v / PATCH)).join();
      if (!patches.has(key)) patches.set(key, []);
      patches.get(key)!.push({
        at: part.matrix.clone(),
        tint: new THREE.Color(tint).multiplyScalar(0.6 + Math.random() * 0.7),
      });
    }
    for (const items of patches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      items.forEach((item, i) => {
        mesh.setMatrixAt(i, item.at);
        mesh.setColorAt(i, item.tint);
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  };
  scatter(
    new THREE.DodecahedronGeometry(1),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    Math.round(amount * 0.35),
    look.rocks,
    [0.25, 1.1],
    0.35,
  );
  if (look.plants)
    scatter(
      tuft(),
      new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }),
      amount,
      look.plants,
      [1.1, 2.4],
      0.05,
    );
  return group;
}

const CHUNKS = 240;
const MARKS = 420;

/** Splinters, tyre marks and ground cover, all attached to the planet. */
export class Scenery extends THREE.Group {
  private readonly cover: THREE.Group;
  private readonly chunks: THREE.InstancedMesh;
  private readonly pieces = Array.from({ length: CHUNKS }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    axis: new THREE.Vector3(1, 0, 0),
    spin: 0,
    turn: 0,
    size: new THREE.Vector3(),
    life: 0,
  }));
  private nextPiece = 0;
  private readonly marks: THREE.InstancedMesh;
  private nextMark = 0;
  private readonly lastWheel = [new THREE.Vector3(), new THREE.Vector3()];
  private skidding = false;

  private readonly matrix4 = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly toPlanet = new THREE.Quaternion();
  private readonly normal = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor(
    private readonly world: number,
    palms: THREE.Vector3[],
    phone: boolean,
  ) {
    super();
    this.cover = groundCover(world, palms, phone ? 4500 : 13000);
    this.add(this.cover);

    this.chunks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      CHUNKS,
    );
    this.matrix4.makeScale(0, 0, 0);
    for (let i = 0; i < CHUNKS; i++) {
      this.chunks.setMatrixAt(i, this.matrix4);
      this.chunks.setColorAt(i, this.color.set(0));
    }

    this.marks = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: looks[world].skid,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      MARKS,
    );
    this.marks.count = 0;
    for (const mesh of [this.chunks, this.marks]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.add(mesh);
    }
  }

  /** Throws bark and leaves from a palm that was just hit. */
  shatter(tree: THREE.Object3D, heading: THREE.Vector3, speed: number) {
    const gold = tree.userData.gold;
    this.normal.copy(tree.position).normalize();
    for (let i = 0; i < 16; i++) {
      const index = this.nextPiece;
      this.nextPiece = (index + 1) % CHUNKS;
      const piece = this.pieces[index];
      const leaf = i % 3 === 0;
      piece.position
        .copy(tree.position)
        .addScaledVector(this.normal, 2 + Math.random() * (leaf ? 26 : 11));
      piece.velocity
        .copy(heading)
        .multiplyScalar(speed * (0.45 + Math.random() * 0.75))
        .addScaledVector(this.normal, 14 + Math.random() * 46);
      piece.velocity.x += spread(64);
      piece.velocity.y += spread(64);
      piece.velocity.z += spread(64);
      piece.axis.randomDirection();
      piece.spin = spread(26);
      piece.size.set(
        leaf ? 2.4 + Math.random() * 2.6 : 0.8 + Math.random() * 2.4,
        0.3 + Math.random() * 0.5,
        leaf ? 0.08 : 0.3 + Math.random() * 0.4,
      );
      piece.life = 1.1 + Math.random() * 0.9;
      this.color
        .set(gold ? 0xffb52e : leaf ? 0x4d7a3c : i % 2 ? 0x8a6346 : 0xb98a5e)
        .multiplyScalar(gold ? 1.6 : 0.5 + worlds[this.world].palm * 0.6);
      this.chunks.setColorAt(index, this.color);
    }
    this.chunks.instanceColor!.needsUpdate = true;
  }

  update(frame: number, car: Car, planet: THREE.Group) {
    this.toPlanet.copy(planet.quaternion).invert();
    this.point.copy(up).multiplyScalar(PLANET_RADIUS).applyQuaternion(this.toPlanet);
    for (const patch of this.cover.children as THREE.InstancedMesh[]) {
      const { center, radius } = patch.boundingSphere!;
      patch.visible = center.distanceTo(this.point) < radius + COVER_RANGE;
    }
    this.moveChunks(Math.min(frame, 0.05));
    this.leaveMarks(car);
  }

  private moveChunks(dt: number) {
    let moving = false;
    for (let i = 0; i < CHUNKS; i++) {
      const piece = this.pieces[i];
      if (piece.life <= 0) continue;
      moving = true;
      piece.life -= dt;
      this.normal.copy(piece.position).normalize();
      piece.velocity.addScaledVector(this.normal, -95 * dt);
      piece.position.addScaledVector(piece.velocity, dt);
      piece.turn += piece.spin * dt;
      if (piece.position.length() < PLANET_RADIUS + 0.3) {
        piece.position.setLength(PLANET_RADIUS + 0.3);
        const fall = piece.velocity.dot(this.normal);
        piece.velocity.addScaledVector(this.normal, -fall * 1.35);
        piece.velocity.multiplyScalar(0.55);
        piece.spin *= 0.5;
      }
      const fade = Math.max(0, Math.min(1, piece.life * 4));
      this.matrix4.compose(
        piece.position,
        this.quat.setFromAxisAngle(piece.axis, piece.turn),
        this.size.copy(piece.size).multiplyScalar(fade),
      );
      this.chunks.setMatrixAt(i, this.matrix4);
    }
    if (moving) this.chunks.instanceMatrix.needsUpdate = true;
  }

  private leaveMarks(car: Car) {
    const slipping = (car.drifting || car.braking) && car.jumpHeight < 0.5;
    for (let i = 0; i < 2; i++) {
      this.point
        .set(-7, i ? 5 : -5, -4)
        .applyEuler(car.rotation)
        .add(car.position)
        .applyQuaternion(this.toPlanet)
        .setLength(PLANET_RADIUS + 0.22);
      const last = this.lastWheel[i];
      this.along.subVectors(this.point, last);
      const length = this.along.length();
      if (!slipping || !this.skidding || length > 40) last.copy(this.point);
      else if (length > 2.5) {
        this.normal.copy(this.point).normalize();
        this.along.normalize();
        this.across.crossVectors(this.normal, this.along);
        this.matrix4
          .makeBasis(this.along, this.across, this.normal)
          .scale(this.size.set(length, 1.3, 1))
          .setPosition(last.lerp(this.point, 0.5));
        this.marks.setMatrixAt(this.nextMark, this.matrix4);
        this.nextMark = (this.nextMark + 1) % MARKS;
        this.marks.count = Math.max(this.marks.count, this.nextMark);
        if (!this.nextMark) this.marks.count = MARKS;
        this.marks.instanceMatrix.needsUpdate = true;
        last.copy(this.point);
      }
    }
    this.skidding = slipping;
  }
}

export const dustColor = (world: number) => new THREE.Color(looks[world].dust);

/** Speed blur, colour and film grain, as a real camera would record it. */
export function createLens(samples: number) {
  return new ShaderPass({
    name: "Lens",
    uniforms: {
      tDiffuse: { value: null },
      uBlur: { value: 0 },
      uSplit: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uBlur;
      uniform float uSplit;
      uniform float uTime;
      varying vec2 vUv;
      float noise(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      }
      void main() {
        vec2 away = vUv - vec2(0.5, 0.56);
        // The car and the road ahead stay sharp; only the edges streak.
        float edge = smoothstep(0.2, 0.72, length(away));
        float grain = noise(gl_FragCoord.xy + fract(uTime) * 61.0);
        vec3 color = vec3(0.0);
        if (uBlur * edge > 0.002) {
          for (int i = 0; i < ${samples}; i++) {
            float t = (float(i) + grain) / float(${samples});
            color += texture2D(tDiffuse, vUv - away * uBlur * edge * t).rgb;
          }
          color /= float(${samples});
        } else color = texture2D(tDiffuse, vUv).rgb;
        if (uSplit > 0.001) {
          color.r = texture2D(tDiffuse, vUv - away * uSplit).r;
          color.b = texture2D(tDiffuse, vUv + away * uSplit).b;
        }
        float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color = max(vec3(0.0), mix(vec3(light), color, 1.1));
        color *= 1.0 + (grain - 0.5) * 0.07;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

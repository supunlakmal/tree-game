import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Every kind is about 44 units tall with its foot at the origin, so one can
// stand in for another without changing where the car hits it.

export type Tree =
  | "palm"
  | "neon"
  | "cactus"
  | "snowy"
  | "burnt"
  | "crystal"
  | "city"
  | "alien"
  | "fir"
  | "fan";

const up = new THREE.Vector3(0, 0, 1);
export const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A colour, brighter than white when `gain` is large enough to glow. */
export const ink = (hex: number, gain = 1) => new THREE.Color(hex).multiplyScalar(gain);
type Ink = THREE.Color | ((p: THREE.Vector3) => THREE.Color);

/** Soft light from a middle point, as on something round and bushy. */
function soften(part: THREE.BufferGeometry, center: THREE.Vector3, rise = 0) {
  const { position, normal } = part.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).sub(center).normalize();
    p.z += rise;
    p.normalize();
    normal.setXYZ(i, p.x, p.y, p.z);
  }
  return part;
}

export function colored(geometry: THREE.BufferGeometry, color: Ink, flat = false) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  if (part !== geometry) geometry.dispose();
  for (const name of Object.keys(part.attributes))
    if (name !== "position" && name !== "normal") part.deleteAttribute(name);
  if (flat) part.computeVertexNormals();
  const { position } = part.attributes;
  const colors = new Float32Array(position.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    (color instanceof THREE.Color ? color : color(p)).toArray(colors, i * 3);
  }
  part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return part;
}

/** A straight piece of wood, glass or stem between two points. */
function rod(
  from: THREE.Vector3,
  to: THREE.Vector3,
  r0: number,
  r1: number,
  color: Ink,
  sides = 6,
) {
  const along = to.clone().sub(from);
  const rod = new THREE.CylinderGeometry(r1, r0, along.length(), sides, 1, true)
    .rotateX(Math.PI / 2)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(up, along.normalize()),
    );
  const middle = from.clone().lerp(to, 0.5);
  return colored(rod.translate(middle.x, middle.y, middle.z), color);
}

/** Rods through a row of points, tapering from r0 to r1. */
function limb(
  points: THREE.Vector3[],
  r0: number,
  r1: number,
  color: (t: number) => THREE.Color,
  sides = 6,
) {
  const last = points.length - 1;
  const r = (i: number) => r0 + ((r1 - r0) * i) / last;
  return points
    .slice(1)
    .map((point, i) =>
      rod(points[i], point, r(i), r(i + 1), color(i / last), sides),
    );
}

export function merge(parts: THREE.BufferGeometry[]) {
  const tree = mergeGeometries(parts)!;
  parts.forEach((part) => part.dispose());
  return tree;
}

/** A rounded lump of leaves, lighter on top. */
function bush(
  center: THREE.Vector3,
  size: number,
  low: THREE.Color,
  high: THREE.Color,
) {
  const ball = new THREE.IcosahedronGeometry(1, 2);
  const { position } = ball.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const bump = Math.sin(p.x * 7 + size) * Math.sin(p.y * 8) * Math.sin(p.z * 6);
    p.multiplyScalar(size * (1 + bump * 0.16));
    p.z *= 0.82;
    position.setXYZ(i, p.x, p.y, p.z);
  }
  ball.translate(center.x, center.y, center.z);
  return soften(
    colored(ball, (q) =>
      low
        .clone()
        .lerp(high, THREE.MathUtils.clamp((q.z - center.z) / size + 0.4, 0, 1)),
    ),
    center,
    0.35,
  );
}

/** Ragged skirts of needles stacked around a trunk. */
function needles(
  count: number,
  [z0, z1]: [number, number],
  [r0, r1]: [number, number],
  tall: number,
  inks: { tip: THREE.Color; body: THREE.Color; top?: THREE.Color },
) {
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const radius = r0 + (r1 - r0) * t;
    const height = tall * (1 - t * 0.35);
    const base = z0 + (z1 - z0) * t;
    const sides = 16;
    const skirt = new THREE.ConeGeometry(radius, height, sides, 3, true)
      .rotateX(Math.PI / 2)
      .rotateZ(i * 1.3);
    const { position } = skirt.attributes;
    for (let k = 0; k < position.count; k++) {
      const x = position.getX(k);
      const y = position.getY(k);
      const out = Math.hypot(x, y) / radius;
      const side = Math.round((Math.atan2(y, x) - i * 1.3) / (Math.PI / 8));
      const jag = side % 2 ? 1 - 0.3 * out : 1 + 0.06 * out;
      // Branches sag towards their ends.
      position.setXYZ(k, x * jag, y * jag, position.getZ(k) - out ** 2 * 1.6);
    }
    skirt.translate(0, 0, base + height / 2);
    return soften(
      colored(skirt, (p) => {
        const out = Math.hypot(p.x, p.y) / radius;
        if (inks.top && out < 0.72) return inks.top;
        return inks.body.clone().lerp(inks.tip, out);
      }),
      at(0, 0, base),
      0.25,
    );
  });
}

// Glowing tubes on a dark pole, like a sign outside a club.
function neon() {
  const pole = ink(0x2a2140);
  const inks = [ink(0xff4fd0, 3.4), ink(0x38e8ff, 3.2), ink(0xa066ff, 3.4)];
  const parts = [rod(at(0, 0, -1.5), at(0, 0, 38), 1.15, 0.7, pole, 8)];
  for (let i = 0; i < 5; i++)
    parts.push(rod(at(0, 0, 6 + i * 6.5), at(0, 0, 7.1 + i * 6.5), 1.6, 1.6, inks[i % 3], 8));
  for (let i = 0; i < 10; i++) {
    const turn = i * 2.4;
    const reach = 15 + (i % 3) * 2.5;
    const points = Array.from({ length: 8 }, (_, j) => {
      const t = j / 7;
      return at(
        Math.cos(turn) * reach * t,
        Math.sin(turn) * reach * t,
        38 + (9 + (i % 2) * 5) * t - 19 * t * t,
      );
    });
    parts.push(...limb(points, 0.5, 0.28, () => inks[i % 3], 4));
  }
  return merge(parts);
}

function cactus() {
  const ridge = ink(0x6d9a4e);
  const groove = ink(0x335a33);
  const column = (x: number, y: number, z: number, r: number, tall: number) => {
    const ribs = 9;
    const body = new THREE.CapsuleGeometry(r, tall - r * 2, 3, ribs * 2, 1)
      .rotateX(Math.PI / 2);
    const { position } = body.attributes;
    for (let i = 0; i < position.count; i++) {
      const [px, py] = [position.getX(i), position.getY(i)];
      const rib = 1 + 0.13 * Math.cos(Math.atan2(py, px) * ribs);
      position.setXY(i, px * rib, py * rib);
    }
    body.translate(x, y, z + tall / 2);
    return colored(body, (p) =>
      Math.cos(Math.atan2(p.y - y, p.x - x) * ribs) > 0 ? ridge : groove,
    );
  };
  const parts = [column(0, 0, -3, 3.3, 45)];
  for (const [side, z, tall] of [[1, 15, 19], [-1, 21, 14]]) {
    const y = side * 9;
    parts.push(
      rod(at(0, side * 2, z), at(0, y, z + 1), 2, 2.1, groove, 10),
      column(0, y, z - 1.4, 2.1, tall),
    );
  }
  for (const [y, z] of [[0, 42], [9, 32.8], [-9, 33.8]])
    parts.push(
      colored(
        new THREE.ConeGeometry(1.7, 2, 7).rotateX(-Math.PI / 2).translate(0, y, z),
        ink(0xff6fa0, 1.3),
        true,
      ),
    );
  return merge(parts);
}

function snowy() {
  return merge([
    rod(at(0, 0, -1.5), at(0, 0, 12), 1.7, 1.3, ink(0x4d3b33), 8),
    ...needles(6, [5, 33], [14, 4.5], 13, {
      body: ink(0x6f93a0),
      tip: ink(0x2c5350),
      top: ink(0xffffff, 1.25),
    }),
  ]);
}

function fir() {
  return merge([
    rod(at(0, 0, -1.5), at(0, 0, 40), 2.1, 0.5, ink(0x6a432e), 8),
    ...needles(9, [13, 41], [10.5, 2.6], 9, {
      body: ink(0x24452b),
      tip: ink(0x6f9a48),
    }),
  ]);
}

// Charred wood that still glows at the ends.
function burnt() {
  const char = ink(0x2b2224);
  const ember = ink(0xff5a14, 4.5);
  const spine = [at(0, 0, -1.5), at(0.8, 0, 9), at(-0.6, 0.9, 19), at(1, 0, 29), at(0.2, -0.8, 39)];
  const parts = limb(spine, 2.5, 0.6, (t) => (t === 0.25 ? ink(0x5a2a1c) : char), 7);
  for (let i = 0; i < 9; i++) {
    const turn = i * 2.4;
    const z = 13 + i * 2.7;
    const reach = 13 - i * 0.75;
    const go = (d: number, rise: number, bend = 0) =>
      at(Math.cos(turn + bend) * d, Math.sin(turn + bend) * d, z + rise);
    const elbow = go(reach * 0.55, 3);
    const end = go(reach, 9.5, 0.2);
    const tip = end.clone().lerp(elbow, -0.22);
    parts.push(
      rod(go(0, 0), elbow, 0.85, 0.6, char, 5),
      rod(elbow, end, 0.6, 0.3, char, 5),
      rod(end, tip, 0.34, 0.06, ember, 5),
      rod(elbow, go(reach * 0.85, 2.4, -0.5), 0.4, 0.1, char, 4),
    );
  }
  return merge(parts);
}

function crystal() {
  const low = ink(0x4c4a86);
  const high = ink(0xb9e6ff, 1.9);
  const shard = (turn: number, tilt: number, r: number, tall: number) => {
    const body = new THREE.CylinderGeometry(r, r * 0.72, tall * 0.76, 6, 1, true)
      .rotateX(Math.PI / 2)
      .translate(0, 0, tall * 0.38);
    const point = new THREE.ConeGeometry(r, tall * 0.24, 6, 1, true)
      .rotateX(Math.PI / 2)
      .translate(0, 0, tall * 0.88);
    return [body, point].map((piece) =>
      colored(
        piece.rotateY(tilt).rotateZ(turn).translate(0, 0, -2),
        (p) => low.clone().lerp(high, THREE.MathUtils.clamp(p.z / tall, 0, 1) ** 1.5),
        true,
      ),
    );
  };
  return merge([
    ...shard(0, 0.05, 3.6, 46),
    ...shard(0.6, 0.42, 2.5, 30),
    ...shard(2.5, 0.36, 2.7, 35),
    ...shard(4.1, 0.55, 2.1, 24),
    ...shard(5.3, 0.3, 1.9, 28),
  ]);
}

// A round street tree with strings of warm lights.
function city() {
  const wood = ink(0x6b5140);
  const [low, high] = [ink(0x3d7048, 1.3), ink(0xa2cf6c, 1.4)];
  const parts = [
    rod(at(0, 0, -1.5), at(0, 0, 20), 1.7, 1.2, wood, 8),
    rod(at(0, 0, 17), at(4.5, 3, 27), 0.9, 0.6, wood),
    rod(at(0, 0, 17), at(-4.5, -3, 27), 0.9, 0.6, wood),
    bush(at(0, 0, 34), 10.5, low, high),
    bush(at(6.5, 4, 28), 7.5, low, high),
    bush(at(-6.5, -3.5, 28.5), 7.8, low, high),
  ];
  for (let i = 0; i < 22; i++) {
    const turn = i * 1.05;
    const z = 22.5 + i * 0.9;
    const r = 13.6 * Math.sqrt(Math.max(0.1, 1 - ((z - 30) / 14) ** 2));
    parts.push(
      colored(
        new THREE.OctahedronGeometry(0.55).translate(Math.cos(turn) * r, Math.sin(turn) * r, z),
        ink(0xffc266, 5),
      ),
    );
  }
  return merge(parts);
}

// Tall caps with a glowing underside.
function alien() {
  const [foot, neck] = [ink(0x5b3a6b), ink(0xd7b6c9)];
  const cap = (base: THREE.Vector3, lean: number, tall: number, r: number) => {
    const points = Array.from({ length: 7 }, (_, i) => {
      const t = i / 6;
      return at(base.x + lean * t * t, base.y, base.z + tall * t);
    });
    const top = points[6];
    const dome = new THREE.SphereGeometry(r, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 0.62)
      .translate(top.x, top.y, top.z - 1);
    const gills = new THREE.ConeGeometry(r * 0.98, r * 0.3, 18, 1, true)
      .rotateX(-Math.PI / 2)
      .translate(top.x, top.y, top.z - 1 - r * 0.15);
    return [
      ...limb(points, r * 0.19, r * 0.11, (t) => foot.clone().lerp(neck, t), 8),
      colored(dome, (p) => {
        const spot = Math.sin(p.x * 0.9) * Math.sin(p.y * 0.9 + 1) > 0.45;
        return spot ? ink(0xffd9a0, 1.5) : ink(0xc452b4, 1.6);
      }),
      colored(gills, ink(0x4dffd8, 2.6), true),
    ];
  };
  return merge([
    ...cap(at(0, 0, -1.5), 4, 40, 13),
    ...cap(at(1, 3, -1.5), -7, 24, 7.5),
    ...cap(at(-1, -3, -1.5), 6, 15, 5),
  ]);
}

// A straight beach palm with round, open fans.
function fan() {
  const points = Array.from({ length: 10 }, (_, i) => at(0, 0, -1.5 + i * 3.95));
  const parts = limb(points, 1.9, 1.05, (t) => ink(Math.round(t * 9) % 2 ? 0xb39a7c : 0x8d7459), 8);
  const spots: number[] = [];
  const colors: number[] = [];
  const corner = (p: THREE.Vector3, color: THREE.Color) => {
    spots.push(p.x, p.y, p.z);
    colors.push(color.r, color.g, color.b);
  };
  const greens = [0x3f8a45, 0x569c48, 0x2f7a4a].map((hex) => ink(hex));
  const light = ink(0xb7cf62);
  const dry = ink(0xa88a55);
  for (let i = 0; i < 22; i++) {
    const old = i < 6;
    const turn = i * 2.4;
    const rise = old ? -0.75 : -0.35 + ((i - 6) / 15) * 1.6;
    const out = at(Math.cos(turn) * Math.cos(rise), Math.sin(turn) * Math.cos(rise), Math.sin(rise));
    const across = at(-Math.sin(turn), Math.cos(turn), 0);
    const lift = out.clone().cross(across).multiplyScalar(-1);
    const hub = at(0, 0, 34.5).addScaledVector(out, old ? 4 : 8);
    const green = old ? dry : greens[i % 3];
    const size = old ? 7 : 10;
    parts.push(rod(at(0, 0, 34), hub, 0.3, 0.2, green, 4));
    for (let j = -5; j <= 5; j++) {
      const open = j * 0.27;
      const tip = hub
        .clone()
        .addScaledVector(out, Math.cos(open) * size)
        .addScaledVector(across, Math.sin(open) * size)
        .addScaledVector(up, -Math.abs(j) * 0.25 - 1.2);
      const middle = hub.clone().lerp(tip, 0.55).addScaledVector(lift, 0.5);
      const wide = across
        .clone()
        .multiplyScalar(Math.cos(open))
        .addScaledVector(out, -Math.sin(open))
        .multiplyScalar(0.95);
      const [l, r] = [middle.clone().add(wide), middle.clone().sub(wide)];
      for (const p of [hub, l, r]) corner(p, green);
      corner(l, green);
      corner(tip, old ? dry : light);
      corner(r, green);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  leaves.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  leaves.computeVertexNormals();
  parts.push(leaves);
  return merge(parts);
}

// A slim curved trunk and feathered fronds, all swept downwind along +x.
function palm() {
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

const kinds: Record<Tree, () => THREE.BufferGeometry> = {
  palm,
  neon,
  cactus,
  snowy,
  burnt,
  crystal,
  city,
  alien,
  fir,
  fan,
};
export const createTree = (kind: Tree) => kinds[kind]();

import * as THREE from "three";
import {
  at,
  bush,
  colored,
  ink,
  limb,
  merge,
  needles,
  rod,
  striped,
  up,
} from "./shape";

// Trees of the places that are only seen on the way.

/** Lollipops and candy canes. */
function candy() {
  const [red, white, pink] = [ink(0xff2d55, 1.3), ink(0xffffff, 1.25), ink(0xff8fc7, 1.35)];
  const cane = (turn: number, far: number, tall: number) => {
    const hook = Array.from({ length: 15 }, (_, i) => {
      const t = Math.max(0, i - 7) / 7;
      const a = t * Math.PI * 1.05;
      const out = far + 3.4 * (1 - Math.cos(a));
      return at(
        Math.cos(turn) * out,
        Math.sin(turn) * out,
        i < 8 ? -1.5 + ((tall + 1.5) * i) / 7 : tall + 3.4 * Math.sin(a),
      );
    });
    let n = 0;
    return limb(hook, 0.95, 0.85, () => (n++ % 2 ? white : red), 6);
  };
  const ball = (x: number, y: number, z: number, r: number, fine: number, a: THREE.Color, b: THREE.Color) =>
    striped(
      new THREE.SphereGeometry(r, fine, 12)
        .rotateZ(Math.PI / 2)
        .scale(0.5, 1, 1)
        .translate(x, y, z),
      (p) => {
        const turn = Math.atan2(p.z - z, p.y - y);
        const d = Math.hypot(p.z - z, p.y - y) / r;
        return Math.sin(turn * 3 + d * 5) > 0 ? a : b;
      },
    );
  return merge([
    rod(at(0, 0, -1.5), at(0, 0, 30), 0.9, 0.9, white, 8),
    ball(0, 0, 36, 9.5, 28, red, white),
    rod(at(3, 7, -1.5), at(3, 7, 17), 0.6, 0.6, white, 6),
    ball(3, 7, 21, 5.6, 14, pink, ink(0x7fe3ff, 1.3)),
    ...cane(3.6, 4.5, 17),
    ...cane(5.2, 6, 10),
  ]);
}

/** Branching coral with swaying ribbons of weed. */
function coral() {
  const parts: THREE.BufferGeometry[] = [];
  const low = ink(0xc22f5c);
  const tip = ink(0xffa27a, 1.9);
  const grow = (from: THREE.Vector3, way: THREE.Vector3, long: number, r: number, depth: number, seed: number) => {
    const to = from.clone().addScaledVector(way, long);
    parts.push(rod(from, to, r, r * 0.72, low.clone().lerp(tip, 1 - depth / 3), 5));
    if (!depth) {
      parts.push(
        colored(new THREE.OctahedronGeometry(r * 1.25).translate(to.x, to.y, to.z), ink(0xffd2a8, 2.2)),
      );
      return;
    }
    for (let i = 0; i < 3; i++) {
      const turn = seed + i * 2.1;
      const next = way
        .clone()
        .add(at(Math.cos(turn) * 0.62, Math.sin(turn) * 0.62, 0.22))
        .normalize();
      grow(to, next, long * 0.76, r * 0.68, depth - 1, seed * 1.7 + i);
    }
  };
  grow(at(0, 0, -1.5), at(0.05, 0, 1).normalize(), 15.5, 2.4, 3, 0.8);
  for (let i = 0; i < 6; i++) {
    const turn = i * 1.05 + 0.3;
    const points = Array.from({ length: 7 }, (_, j) =>
      at(
        Math.cos(turn) * (6 + Math.sin(j * 1.3 + i) * 1.4),
        Math.sin(turn) * (6 + Math.cos(j * 1.1 + i) * 1.4),
        -1.5 + j * (2.6 + (i % 3)),
      ),
    );
    parts.push(...limb(points, 0.9, 0.15, (t) => ink(0x1f8f6a).lerp(ink(0x9dffb0, 1.4), t), 3));
  }
  return merge(parts);
}

/** A crooked trunk under clouds of petals or autumn leaves. */
function leafy(wood: THREE.Color, [low, high, other]: THREE.Color[], wide: number) {
  const spine = [at(0, 0, -1.5), at(1.2, 0.4, 8), at(-0.6, 1, 16), at(0.8, -0.4, 24), at(0, 0, 32)];
  const parts = limb(spine, 2.1, 0.8, () => wood, 7);
  const tufts: [number, number, number, number][] = [
    [0, 0, 38, 8.6], [0.72, 0.5, 31, 7.6], [-0.75, -0.35, 32, 7.4],
    [-0.35, 0.8, 27, 6], [0.4, -0.85, 27.5, 6.2], [0.95, -0.2, 25, 4.8], [-0.95, 0.3, 24.5, 4.6],
  ];
  tufts.forEach(([x, y, z, r], i) => {
    const center = at(x * wide, y * wide, z);
    if (i) parts.push(rod(at(0, 0, z - 11), center, 0.75, 0.35, wood, 5));
    parts.push(
      bush(center, r, i % 3 === 2 ? other : low, high, i < 2 ? 2 : 1),
    );
  });
  return merge(parts);
}
const blossom = () =>
  leafy(ink(0x4a3036), [ink(0xe86f9c, 1.15), ink(0xffd9e8, 1.35), ink(0xff9dbf, 1.2)], 11);
const maple = () =>
  leafy(ink(0x5a3a28), [ink(0xc2341c, 1.2), ink(0xffb13a, 1.35), ink(0xe8681e, 1.2)], 12.5);

/** What is left of a temple. */
function column() {
  const stone = ink(0xe0c08a);
  const shade = ink(0xa98654);
  const gold = ink(0xffc23a, 1.5);
  const drum = (x: number, y: number, z: number, r0: number, r1: number, tall: number) => {
    const body = new THREE.CylinderGeometry(r1, r0, tall, 24, 1)
      .rotateX(Math.PI / 2)
      .translate(x, y, z + tall / 2);
    return striped(body, (p) =>
      Math.floor(((Math.atan2(p.y - y, p.x - x) + Math.PI) / Math.PI) * 12) % 2 ? stone : shade,
    );
  };
  const block = (x: number, y: number, z: number, w: number, h: number, color: THREE.Color) =>
    colored(new THREE.BoxGeometry(w, w, h).translate(x, y, z), color);
  const ring = (z: number, r: number) =>
    colored(
      new THREE.CylinderGeometry(r, r, 1, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, z),
      gold,
    );
  const fallen = new THREE.CylinderGeometry(3.1, 3.1, 9, 18).translate(9, 3, 2.2);
  return merge([
    block(0, 0, 0.6, 10.5, 4.2, shade),
    block(0, 0, 3.2, 8.8, 1.6, stone),
    drum(0, 0, 4, 3.7, 3.5, 9.6),
    drum(0.25, -0.1, 13.6, 3.5, 3.35, 9.4),
    drum(-0.15, 0.2, 23, 3.4, 3.2, 9.2),
    drum(0.1, 0, 32.2, 3.2, 4.9, 5),
    ring(13.4, 3.75),
    ring(31.6, 3.6),
    block(0.3, 0, 38.6, 9.6, 2.8, stone),
    colored(
      new THREE.ConeGeometry(4.6, 4.4, 5).rotateX(Math.PI / 2).translate(-0.8, 0.6, 42),
      shade,
      true,
    ),
    striped(fallen, (p) => (Math.sin(p.z * 3 + p.x * 2) > 0 ? stone : shade)),
  ]);
}

/** Bare and bent, with moss and a few pale lights. */
function twisted() {
  const bark = ink(0x3b382f);
  const moss = ink(0x6f8a4a);
  const spine = [
    at(0, 0, -1.5), at(1.8, 0.6, 6), at(-0.9, 1.9, 13), at(-2.8, -0.3, 20),
    at(0.4, -2.1, 27), at(2.6, 0.2, 33), at(1, 1.6, 40),
  ];
  const parts = limb(spine, 3, 0.5, (t) => bark.clone().lerp(moss, t * 0.3), 7);
  for (let i = 0; i < 5; i++) {
    const turn = i * 1.26;
    parts.push(rod(at(0, 0, 3), at(Math.cos(turn) * 6, Math.sin(turn) * 6, -1.5), 1.2, 0.35, bark, 5));
  }
  for (let i = 0; i < 9; i++) {
    const from = spine[2 + (i % 4)].clone().lerp(spine[3 + (i % 4)], (i % 3) / 3);
    const turn = i * 2.4 + 0.5;
    const reach = 13 - i * 0.6;
    const arm = [0, 0.3, 0.55, 0.8, 1].map((t, j) =>
      from
        .clone()
        .add(
          at(
            Math.cos(turn + t * 0.9) * reach * t,
            Math.sin(turn + t * 0.9) * reach * t,
            6 * t * (1.5 - t) + (j % 2 ? 1.4 : -0.6) * (j ? 1 : 0),
          ),
        ),
    );
    parts.push(...limb(arm, 0.95, 0.15, () => bark, 5));
    for (const j of [2, 3]) {
      const hang = arm[j];
      parts.push(
        rod(hang, at(hang.x, hang.y, hang.z - 5 - (i % 3) * 2), 0.5, 0.05, moss, 4),
      );
    }
    if (i % 3 === 0) {
      const end = arm[4];
      parts.push(
        rod(end, at(end.x, end.y, end.z - 3), 0.08, 0.08, bark, 3),
        colored(
          new THREE.OctahedronGeometry(0.95).translate(end.x, end.y, end.z - 3.8),
          ink(0xb8ff6a, 4),
        ),
      );
    }
  }
  return merge(parts);
}

/** Fans of magenta and teal crystal with loose shards above. */
function gem() {
  const shard = (base: THREE.Vector3, way: THREE.Vector3, r: number, tall: number, teal: boolean) => {
    const low = ink(teal ? 0x0f4a63 : 0x4a1266);
    const high = ink(teal ? 0x4dffe6 : 0xff5ae0, 2.3);
    const turn = new THREE.Quaternion().setFromUnitVectors(up, way.clone().normalize());
    return [
      new THREE.CylinderGeometry(r, r * 0.55, tall * 0.7, 5, 1, true).translate(0, tall * 0.35, 0),
      new THREE.ConeGeometry(r, tall * 0.3, 5, 1, true).translate(0, tall * 0.85, 0),
    ].map((part) =>
      colored(
        part.rotateX(Math.PI / 2).applyQuaternion(turn).translate(base.x, base.y, base.z),
        (p) => low.clone().lerp(high, THREE.MathUtils.clamp(p.distanceTo(base) / tall, 0, 1) ** 1.3),
        true,
      ),
    );
  };
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const turn = i * 2.4;
    const lean = 0.12 + (i / 11) * 0.95;
    parts.push(
      ...shard(
        at(0, 0, -2),
        at(Math.cos(turn) * lean, Math.sin(turn) * lean, 1),
        2.6 - i * 0.1,
        38 - i * 1.9,
        i % 3 === 1,
      ),
    );
  }
  for (let i = 0; i < 4; i++) {
    const turn = i * 1.7;
    const spot = at(Math.cos(turn) * 7, Math.sin(turn) * 7, 33 + i * 3);
    parts.push(
      colored(
        new THREE.OctahedronGeometry(1.5).scale(1, 1, 2).translate(spot.x, spot.y, spot.z),
        ink(i % 2 ? 0x6dffe9 : 0xff86ea, 2.6),
        true,
      ),
    );
  }
  return merge(parts);
}

/** Puffs of cloud on a pale stem. */
function cloud() {
  const stem = ink(0xf2d9a8, 1.15);
  const [low, high] = [ink(0xe3e2f2, 1.2), ink(0xfffaf0, 1.6)];
  const points = [at(0, 0, -1.5), at(1.6, 0, 8), at(-0.8, 1, 17), at(0.6, 0, 27)];
  return merge([
    ...limb(points, 1.6, 0.9, () => stem, 8),
    bush(at(0, 0, 35), 9.5, low, high),
    bush(at(7.6, 1, 31), 6.4, low, high),
    bush(at(-7.4, -1.2, 32), 6.8, low, high),
    bush(at(0.5, 6.6, 30.5), 5.4, low, high, 1),
    bush(at(-1, -6.8, 31), 5.4, low, high, 1),
    bush(at(-5.2, 3, 19), 3.4, low, high, 1),
  ]);
}

/** A broken radio mast that still has power. */
function antenna() {
  const steel = ink(0x59655c);
  const rust = ink(0x8a4a26);
  const parts: THREE.BufferGeometry[] = [];
  const leg = (i: number, z: number) => {
    const turn = (i * Math.PI * 2) / 3;
    const r = 5.6 - z * 0.12;
    return at(Math.cos(turn) * r, Math.sin(turn) * r, z);
  };
  const floors = [-1.5, 6, 13, 19.5, 25.5, 31];
  for (let i = 0; i < 3; i++)
    for (let f = 0; f < 5; f++) {
      const [z0, z1] = [floors[f], floors[f + 1]];
      parts.push(
        rod(leg(i, z0), leg(i, z1), 0.55, 0.5, f % 2 ? rust : steel, 5),
        rod(leg(i, z0), leg(i + 1, z1), 0.24, 0.24, steel, 4),
        rod(leg(i, z1), leg(i + 1, z1), 0.28, 0.28, steel, 4),
      );
    }
  // The top has snapped and hangs to one side.
  const bent = at(7.5, 3, 40);
  parts.push(
    rod(at(0.6, 0, 31), bent, 0.9, 0.4, rust, 6),
    rod(at(0, 0, 30), at(-0.6, 0.4, 44), 0.35, 0.12, steel, 5),
    colored(
      new THREE.SphereGeometry(4.6, 14, 5, 0, Math.PI * 2, 0, 1.1)
        .rotateX(Math.PI * 0.72)
        .translate(-4.5, 0, 24),
      ink(0xa9b8a4),
    ),
    rod(at(-4.5, -1, 24), at(-6.5, -5, 27), 0.2, 0.2, steel, 4),
  );
  for (const [p, color] of [
    [bent, 0xff3b2a], [at(-0.6, 0.4, 44), 0x9dff3a], [at(-6.5, -5, 27), 0x9dff3a],
    [leg(0, 13), 0xff3b2a], [leg(1, 25.5), 0x9dff3a],
  ] as [THREE.Vector3, number][])
    parts.push(
      colored(new THREE.IcosahedronGeometry(0.85, 1).translate(p.x, p.y, p.z), ink(color, 5)),
    );
  return merge(parts);
}

/** Slim and frosted, catching the colours of the sky. */
function pine() {
  return merge([
    rod(at(0, 0, -1.5), at(0, 0, 44), 1.5, 0.4, ink(0x3a3440), 8),
    ...needles(11, [6, 41], [8, 1.9], 7.5, {
      body: ink(0x1d3b52),
      tip: ink(0x8fd9e8, 1.3),
    }),
  ]);
}

export const groves = {
  candy,
  coral,
  blossom,
  column,
  twisted,
  gem,
  cloud,
  maple,
  antenna,
  pine,
};

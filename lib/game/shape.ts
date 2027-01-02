import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Small building blocks with colours baked in, for trees and power-ups.

export const up = new THREE.Vector3(0, 0, 1);
export const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A colour, brighter than white when `gain` is large enough to glow. */
export const ink = (hex: number, gain = 1) => new THREE.Color(hex).multiplyScalar(gain);
export type Ink = THREE.Color | ((p: THREE.Vector3) => THREE.Color);

/** Soft light from a middle point, as on something round and bushy. */
export function soften(part: THREE.BufferGeometry, center: THREE.Vector3, rise = 0) {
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
export function rod(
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
export function limb(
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
export function bush(
  center: THREE.Vector3,
  size: number,
  low: THREE.Color,
  high: THREE.Color,
  detail = 2,
) {
  const ball = new THREE.IcosahedronGeometry(1, detail);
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
export function needles(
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

/** Colours whole triangles, so stripes keep a hard edge. */
export function striped(
  geometry: THREE.BufferGeometry,
  color: (middle: THREE.Vector3) => THREE.Color,
) {
  const part = colored(geometry, ink(0));
  const { position, color: paint } = part.attributes;
  const p = new THREE.Vector3();
  const middle = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    middle.set(0, 0, 0);
    for (let j = 0; j < 3; j++)
      middle.add(p.fromBufferAttribute(position, i + j));
    const { r, g, b } = color(middle.divideScalar(3));
    for (let j = 0; j < 3; j++) paint.setXYZ(i + j, r, g, b);
  }
  return part;
}

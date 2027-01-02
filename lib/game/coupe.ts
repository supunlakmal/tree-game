import * as THREE from "three";
import { paintTexture } from "./texture";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";

// Shared by the player, the patrols and the ghost. x is forward, z is up.
export interface CoupeOptions {
  paint: THREE.ColorRepresentation;
  model?: number;
  police?: boolean;
  /** Panel lines, trim and inner parts. Left out on cars seen from afar. */
  detail?: boolean;
}

type Row = [number, number][];

// Join mirrored cross-sections into one smooth panel.
function skin(stations: { x: number; half: Row }[], caps = false) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const rows = stations.map(({ x, half }) =>
    [
      ...half
        .slice()
        .reverse()
        .map(([y, z]) => [x, -y, z]),
      ...half.filter(([y]) => y > 0).map(([y, z]) => [x, y, z]),
    ] as number[][],
  );
  const columns = rows[0].length;
  rows.forEach((row, i) =>
    row.forEach((p, j) => {
      positions.push(...p);
      uvs.push(i / (rows.length - 1), j / (columns - 1));
      if (i && j) {
        const d = i * columns + j;
        const [a, b, c] = [d - columns - 1, d - columns, d - 1];
        index.push(a, c, b, b, c, d);
      }
    }),
  );
  if (caps)
    for (const row of [rows[0], rows[rows.length - 1]]) {
      const start = positions.length / 3;
      row.forEach((p) => {
        positions.push(...p);
        uvs.push(0, 0);
      });
      for (let i = 1; i < columns - 1; i++)
        index.push(start, start + i, start + i + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Two rings of small LEDs around a dark centre.
function lampTexture() {
  const map = paintTexture(128, 128, (c) => {
  c.fillStyle = "#1c0202";
  c.fillRect(0, 0, 128, 128);
  c.lineWidth = 11;
  c.strokeStyle = "#7d0b05";
  for (const r of [51, 27]) {
    c.beginPath();
    c.arc(64, 64, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = "#ff2a16";
  for (const [r, count, size] of [
    [51, 26, 5.4],
    [27, 14, 5],
  ])
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      c.beginPath();
      c.arc(64 + r * Math.cos(a), 64 + r * Math.sin(a), size, 0, Math.PI * 2);
      c.fill();
    }
  });
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function plateTexture() {
  const map = paintTexture(128, 40, (c) => {
    c.fillStyle = "#e9e6da";
    c.fillRect(0, 0, 128, 40);
    c.strokeStyle = "#1b2440";
    c.lineWidth = 3;
    c.strokeRect(3, 3, 122, 34);
    c.fillStyle = "#1b2440";
    c.font = "bold 20px Arial";
    c.textAlign = "center";
    c.fillText("WRECK 60", 64, 27);
  });
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Tiny tilted flakes that catch the light like metallic paint.
function flakeTexture() {
  const map = paintTexture(128, 128, (c) => {
    c.fillStyle = "#8080ff";
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      const tilt = () => Math.round(128 + (Math.random() - 0.5) * 120);
      c.fillStyle = "rgb(" + tilt() + "," + tilt() + ",240)";
      c.fillRect(Math.random() * 128, Math.random() * 128, 1.4, 1.4);
    }
  });
  if (map) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(7, 7);
  }
  return map;
}

export function createCoupe({
  paint,
  model = 0,
  police,
  detail,
}: CoupeOptions) {
  const materials = {
    paint: new THREE.MeshPhysicalMaterial({
      color: paint,
      metalness: 0.62,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      side: THREE.DoubleSide,
      ...(detail && {
        normalMap: flakeTexture(),
        normalScale: new THREE.Vector2(0.16, 0.16),
      }),
    }),
    glass: new THREE.MeshStandardMaterial({
      color: detail ? 0x10161f : 0x05070c,
      metalness: 0.7,
      roughness: 0.05,
      side: THREE.DoubleSide,
      transparent: !!detail,
      opacity: detail ? 0.78 : 1,
    }),
    black: new THREE.MeshStandardMaterial({
      color: 0x0a0b0e,
      metalness: 0.3,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xb9bdc4,
      metalness: 1,
      roughness: 0.16,
      side: THREE.DoubleSide,
    }),
    stripe: new THREE.MeshStandardMaterial({
      color: police ? 0xdfe5ee : 0x0a0b0e,
      metalness: 0.2,
      roughness: 0.45,
    }),
    lamp: new THREE.MeshBasicMaterial({ map: lampTexture() }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xff8a1c,
      emissive: 0xff6a00,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    }),
    plate: new THREE.MeshStandardMaterial({
      map: detail ? plateTexture() : null,
      roughness: 0.5,
    }),
    beam: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.6, 2.3, 1.7),
    }),
  };
  type Finish = keyof typeof materials;
  const parts = {} as Record<Finish, THREE.BufferGeometry[]>;
  const matrix = new THREE.Matrix4();
  const add = (
    finish: Finish,
    geometry: THREE.BufferGeometry,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    matrix.makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
    matrix.setPosition(x, y, z);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    (parts[finish] ??= []).push(flat.applyMatrix4(matrix));
  };
  const box = (
    finish: Finish,
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    h: number,
    r = 0.1,
    ry = 0,
  ) => add(finish, new RoundedBoxGeometry(l, w, h, 2, r), x, y, z, 0, ry);

  // Lower body: x, half width, shoulder height, sill height.
  const hull = [
    [-11.6, 4.95, 2.35, -1.9],
    [-11.2, 5.2, 2.62, -2.3],
    [-9.4, 5.38, 2.62, -2.5],
    [-7, 5.5, 2.55, -2.6],
    [-4, 5.36, 2.36, -2.7],
    [0, 5.24, 2.2, -2.7],
    [4, 5.26, 2.15, -2.7],
    [7, 5.36, 2.05, -2.6],
    [9.6, 5.2, 1.8, -2.4],
    [11.2, 4.95, 1.5, -2.1],
    [11.8, 4.6, 1.1, -1.7],
  ];
  add(
    "paint",
    skin(
      hull.map(([x, w, top, sill]) => ({
        x,
        half: [
          [0, top + 0.28],
          [w * 0.55, top + 0.22],
          [w * 0.86, top],
          [w * 0.96, top - 0.28],
          [w, top - 0.95],
          [w * 0.985, 0],
          [w, sill * 0.45],
          [w * 0.93, sill],
        ],
      })),
      true,
    ),
  );
  box("black", 0, 0, -2.75, 21.5, 9.6, 0.7);

  // Cabin: x, roof height, half width at the roof line, half width at the belt.
  const cabin = [
    [-8.6, 2.6, 3.9, 4.35],
    [-6.6, 3.78, 3.72, 4.5],
    [-4.6, 4.82, 3.52, 4.6],
    [-3.2, 5.2, 3.45, 4.62],
    [-1, 5.36, 3.45, 4.62],
    [0.9, 5.2, 3.45, 4.6],
    [2.6, 4.1, 3.6, 4.5],
    [4.9, 2.4, 3.9, 4.3],
  ];
  // Trim that hugs the curved panels instead of sinking into them.
  const between = (rows: number[][], x: number, column: number) => {
    const i = Math.max(
      1,
      Math.min(rows.length - 1, rows.findIndex((row) => row[0] >= x)),
    );
    const [a, b] = [rows[i - 1], rows[i]];
    return a[column] + ((b[column] - a[column]) * (x - a[0])) / (b[0] - a[0]);
  };
  const along = (points: number[][], y: number) => {
    const i = Math.max(
      1,
      points.findIndex(([at]) => at >= y),
    );
    const [[ya, za], [yb, zb]] = [points[i - 1], points[i]];
    return za + ((zb - za) * (Math.abs(y) - ya)) / (yb - ya);
  };
  const body = (x: number, y: number) => {
    const w = between(hull, x, 1);
    const top = between(hull, x, 2);
    return along(
      [
        [0, top + 0.28],
        [w * 0.55, top + 0.22],
        [w * 0.86, top],
        [w * 0.96, top - 0.28],
      ],
      Math.abs(y),
    );
  };
  const roofline = (x: number, y: number) => {
    const roof = between(cabin, x, 1) + 0.07;
    return roof - (0.05 * Math.abs(y)) / 2.8;
  };
  const decal = (
    finish: Finish,
    [x0, x1]: [number, number],
    [y0, y1]: [number, number],
    height: (x: number, y: number) => number,
  ) => {
    const grid = new THREE.PlaneGeometry(1, 1, 10, 4);
    const { position } = grid.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = x0 + (position.getX(i) + 0.5) * (x1 - x0);
      const y = y0 + (position.getY(i) + 0.5) * (y1 - y0);
      position.setXYZ(i, x, y, height(x, y) + 0.035);
    }
    grid.computeVertexNormals();
    add(finish, grid);
  };
  const shell = (
    from: number,
    to: number,
    half: (roof: number, top: number, belt: number) => Row,
  ) =>
    skin(
      cabin
        .slice(from, to)
        .map(([x, roof, top, belt]) => ({ x, half: half(roof, top, belt) })),
    );
  add(
    "glass",
    shell(0, 8, (roof, top, belt) => [
      [0, roof],
      [top * 0.8, roof - 0.06],
      [top, Math.max(2.1, roof - 0.42)],
      [belt, 2],
    ]),
  );
  add(
    "paint",
    shell(2, 6, (roof, top) => [
      [0, roof + 0.07],
      [top * 0.8, roof + 0.02],
      [top * 1.02, roof - 0.4],
      [top * 1.04, roof - 0.62],
    ]),
  );
  const arch = new THREE.Shape();
  arch.absarc(0, 0, 3.42, -0.12, Math.PI + 0.12, false);
  arch.absarc(0, 0, 2.88, Math.PI + 0.12, -0.12, true);
  let arches: THREE.BufferGeometry = new THREE.ExtrudeGeometry(arch, {
    depth: 1.25,
    bevelSize: 0.12,
    bevelThickness: 0.12,
    bevelSegments: 2,
    curveSegments: 18,
  });
  // Smoothing is slow, so do it once and copy the result.
  if (detail) arches = toCreasedNormals(arches, 0.6);
  for (const side of [-1, 1]) {
    // Pillars and roof rails frame the glass; sail panels fill the rear quarter.
    const rail = new THREE.BufferGeometry();
    const strip: number[] = [];
    const quad = (points: number[][]) => {
      for (const i of [0, 1, 2, 1, 3, 2]) strip.push(...points[i]);
    };
    for (let i = 0; i < cabin.length - 1; i++) {
      const edge = ([x, roof, top, belt]: number[]) => {
        const low = Math.max(2.1, roof - 0.42);
        const rear = x < -5;
        const drop = rear ? 1 : 0.16;
        return [
          [x, side * top * (rear ? 0.79 : 0.88), roof + 0.05],
          [x, side * top * 1.02, low + 0.05],
          [
            x,
            side * (top + (belt - top) * drop) * 1.02,
            low + (2 - low) * drop,
          ],
        ];
      };
      const a = edge(cabin[i]);
      const b = edge(cabin[i + 1]);
      quad([a[0], a[1], b[0], b[1]]);
      quad([a[1], a[2], b[1], b[2]]);
    }
    rail.setAttribute("position", new THREE.Float32BufferAttribute(strip, 3));
    rail.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute((strip.length / 3) * 2, 2),
    );
    rail.computeVertexNormals();
    add("paint", rail);
    // The door pillar leans in with the glass.
    add(
      "paint",
      new RoundedBoxGeometry(0.55, 0.2, 2.8, 2, 0.08),
      -1.7,
      side * 4.1,
      3.4,
      side * 0.4,
    );
    if (detail) {
      // Shut lines around the door, a recessed handle and a sill crease.
      for (const [x, lean] of [
        [3.3, 0.06],
        [-2.5, -0.1],
      ])
        box("black", x, side * 5.21, 0.1, 0.07, 0.16, 3.5, 0.02, lean);
      box("black", 0.4, side * 5.18, -1.72, 5.8, 0.16, 0.07, 0.02);
      box("black", -1.2, side * 5.24, 0.95, 1.5, 0.14, 0.42, 0.06);
      // Turn signal, side marker and headlight housings.
      box("amber", 11.75, side * 4.85, 0.35, 0.3, 0.5, 0.9, 0.08);
      box("amber", 9.9, side * 5.12, 0.5, 0.9, 0.16, 0.3, 0.05);
      for (const y of [2.36, 4.1])
        add(
          "chrome",
          new THREE.TorusGeometry(0.68, 0.09, 8, 26),
          11.93,
          side * y,
          0.35,
          0,
          Math.PI / 2,
        );
      // Seats show through the glass.
      box("black", -2.2, side * 1.9, 2.5, 0.8, 1.9, 3.1, 0.3, -0.16);
      box("black", -2.5, side * 1.9, 4.3, 0.55, 1.1, 0.8, 0.2, -0.16);
    }

    box("black", 3.4, side * 5.1, 2.7, 0.3, 1.2, 0.2);
    box("chrome", 3.4, side * 5.95, 3, 0.75, 1.1, 0.85, 0.3);
    box("chrome", 0, side * 5.22, -2.25, 9, 0.18, 0.22, 0.08);
    box("chrome", -1.2, side * 5.3, 0.95, 1.1, 0.14, 0.22, 0.06);

    // Bolt-on arches cover the wide wheels.
    for (const x of [-7, 7]) {
      const flare = arches.clone();
      add("paint", flare, x, side * 5.4 + 0.62, -1.35, Math.PI / 2);
      add(
        "black",
        new THREE.CircleGeometry(2.95, 24),
        x,
        side * 5.52,
        -1.35,
        Math.PI / 2,
      );
    }

    for (const y of [2.36, 4.1]) {
      add(
        "lamp",
        new THREE.CircleGeometry(0.8, 28),
        -11.86,
        side * y,
        0.82,
        0,
        -Math.PI / 2,
      );
      add(
        "chrome",
        new THREE.TorusGeometry(0.86, 0.07, 8, 28),
        -11.86,
        side * y,
        0.82,
        0,
        Math.PI / 2,
      );
      add(
        "beam",
        new THREE.CircleGeometry(0.62, 20),
        11.95,
        side * y,
        0.35,
        0,
        Math.PI / 2,
      );
    }
    add(
      "chrome",
      new THREE.CylinderGeometry(0.62, 0.56, 2, 18, 1, true),
      -11.9,
      side * 3.7,
      -2.25,
      0,
      0,
      Math.PI / 2,
    );
    add(
      "black",
      new THREE.CircleGeometry(0.58, 18),
      -12.1,
      side * 3.7,
      -2.25,
      0,
      -Math.PI / 2,
    );
    box("paint", -9.7, side * 3.4, 3.15, 0.9, 0.22, 1.5, 0.08);
    if (model === 2) box("paint", -10.1, side * 6.35, 3.85, 2.9, 0.24, 1.7);
    if (detail && model > 0)
      // Louvres for the faster cars.
      for (let i = 0; i < 3; i++)
        decal(
          "black",
          [8.1 - i * 0.8, 8.5 - i * 0.8],
          side < 0 ? [-3.9, -2.1] : [2.1, 3.9],
          body,
        );
    if (detail && model === 2) {
      // Canards and a side skirt fin.
      box("black", 11.1, side * 5.15, -0.9, 1.5, 0.9, 0.1, 0.03, -0.25);
      box("black", 0, side * 5.5, -2.55, 8.4, 0.75, 0.14, 0.05);
    }
    if (model > 0 && detail) {
      const lane: [number, number] = side < 0 ? [-1.4, -0.5] : [0.5, 1.4];
      decal("stripe", [5.1, 11.3], lane, body);
      decal("stripe", [-4.4, 0.8], lane, roofline);
      decal("stripe", [-11.2, -8.8], lane, body);
    } else if (model > 0 && !police) {
      box("stripe", 7.6, side * 0.95, 2.13, 7, 0.85, 0.12, 0.04, 0.05);
      box("stripe", -1.2, side * 0.95, 5.39, 4.4, 0.85, 0.1, 0.04);
    }
    if (police) box("stripe", -0.4, side * 5.26, 0.1, 6.6, 0.2, 3.1);
  }

  // Tail: lamp panel, bumper, plate and wing.
  box("black", -11.6, 0, 0.82, 0.42, 9.9, 1.9, 0.12);
  box("chrome", -11.95, 0, -0.75, 0.75, 10.7, 0.72, 0.3);
  box("black", -11.6, 0, -1.75, 0.6, 9.4, 1.1, 0.2);
  box("chrome", 11.9, 0, -0.75, 0.7, 10, 0.6, 0.28);
  box("black", 11.7, 0, 0.35, 0.35, 9.4, 1.35, 0.12);
  box("stripe", -12.36, 0, -1.55, 0.1, 2.5, 0.8, 0.04);
  if (!police)
    box("paint", -10.1, 0, 3.95, 2.3, 12.5 + model * 0.35, 0.34, 0.15, -0.12);

  if (detail) {
    // Bonnet and boot shut lines follow the curve of the body.
    for (const side of [-1, 1])
      decal(
        "black",
        [4.8, 11.2],
        side < 0 ? [-4.16, -4.08] : [4.08, 4.16],
        body,
      );
    decal("black", [-8.95, -8.87], [-4.4, 4.4], body);
    // Slatted grille with a badge.
    for (let i = 0; i < 4; i++)
      box("chrome", 11.9, 0, 0.78 - i * 0.28, 0.08, 2.9, 0.07, 0.02);
    box("stripe", 11.97, 0, 0.36, 0.1, 0.7, 0.42, 0.04);
    add(
      "plate",
      new THREE.PlaneGeometry(2.5, 0.8),
      -12.42,
      0,
      -1.55,
      Math.PI / 2,
      -Math.PI / 2,
    );
    // Dashboard and steering wheel.
    box("black", 2.7, 0, 2.55, 1.5, 7.6, 0.7, 0.2);
    add(
      "black",
      new THREE.TorusGeometry(0.72, 0.1, 6, 20),
      1.5,
      1.9,
      3.05,
      0,
      Math.PI / 2 - 0.3,
    );
    if (model > 0) {
      // A splitter in front and a diffuser behind.
      box("black", 11.1, 0, -2.02, 1.9 + model * 0.35, 9.6, 0.24, 0.08);
      for (const y of [-2.4, -0.8, 0.8, 2.4])
        box("black", -11.7, y, -2.3, 1.5, 0.12, 0.8, 0.03);
    }
    if (model === 2) {
      // Roof scoop and a second wing element.
      box("black", -0.9, 0, 5.56, 2.2, 1.7, 0.42, 0.16, 0.08);
      box("black", -11, 0, 4.45, 1, 12.6, 0.16, 0.06, -0.3);
    }
  }

  const group = new THREE.Group();
  for (const finish of Object.keys(parts) as Finish[]) {
    const mesh = new THREE.Mesh(
      mergeGeometries(parts[finish])!,
      materials[finish],
    );
    parts[finish].forEach((geometry) => geometry.dispose());
    mesh.castShadow = finish === "paint" || finish === "glass";
    if (finish === "glass") mesh.renderOrder = 1;
    group.add(mesh);
  }
  return { group, lamps: materials.lamp, materials };
}

export function createWheel(side: number, detail = false) {
  const wheel = new THREE.Group();
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x07070a,
    roughness: 0.8,
  });
  const alloy = new THREE.MeshStandardMaterial({
    color: detail ? 0x8b9099 : 0x3a3d44,
    metalness: 1,
    roughness: 0.26,
  });
  const face = side * 1.04;
  let tread: THREE.BufferGeometry;
  const metal: THREE.BufferGeometry[] = [];
  if (detail) {
    // Turned on a lathe: rounded shoulders, then a dished barrel.
    const turn = (points: number[][]) =>
      new THREE.LatheGeometry(
        points.map(([r, y]) => new THREE.Vector2(r, y)),
        36,
      );
    tread = turn([
      [1.9, -1.02],
      [2.3, -1.08],
      [2.55, -0.94],
      [2.65, -0.66],
      [2.65, 0.66],
      [2.55, 0.94],
      [2.3, 1.08],
      [1.9, 1.02],
    ]);
    const barrel = turn([
      [1.96, -1],
      [1.8, -0.86],
      [1.76, 0.86],
      [1.96, 1],
    ]);
    metal.push(barrel);
    for (let i = 0; i < 5; i++)
      for (const split of [-0.11, 0.11])
        metal.push(
          new THREE.BoxGeometry(1.72, 0.2, 0.24)
            .translate(0.98, 0, 0)
            .rotateZ(side * -0.14)
            .rotateY((i * Math.PI * 2) / 5 + split)
            .translate(0, side * 0.9, 0),
        );
    metal.push(
      new THREE.CylinderGeometry(0.36, 0.42, 0.36, 16).translate(
        0,
        side * 0.9,
        0,
      ),
    );
  } else {
    tread = new THREE.CylinderGeometry(2.65, 2.65, 2.1, 28);
    for (let i = 0; i < 5; i++)
      metal.push(
        new THREE.BoxGeometry(3.5, 0.16, 0.34)
          .rotateY((i * Math.PI) / 5)
          .translate(0, face - side * 0.12, 0),
      );
  }
  metal.push(
    new THREE.TorusGeometry(1.86, 0.12, 8, 32)
      .rotateX(Math.PI / 2)
      .translate(0, face, 0),
  );
  const tire = new THREE.Mesh(tread, rubber);
  tire.castShadow = true;
  if (detail) rubber.side = alloy.side = THREE.DoubleSide;
  wheel.add(tire, new THREE.Mesh(mergeGeometries(metal)!, alloy));
  wheel.userData.alloy = alloy;
  metal.forEach((part) => part.dispose());
  return wheel;
}

/** Disc and caliper. Fixed to the axle, so the caliper does not spin. */
export function createBrake(side: number) {
  const brake = new THREE.Group();
  brake.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.16, 32).translate(
        0,
        side * 0.42,
        0,
      ),
      new THREE.MeshStandardMaterial({
        color: 0x6d7076,
        metalness: 1,
        roughness: 0.42,
      }),
    ),
    new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.44, 1.5).translate(-1.2, side * 0.5, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xe0281a, roughness: 0.4 }),
    ),
  );
  return brake;
}

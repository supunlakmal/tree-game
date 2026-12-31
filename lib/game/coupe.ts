import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Shared by the player, the patrols and the ghost. x is forward, z is up.
export interface CoupeOptions {
  paint: THREE.ColorRepresentation;
  model?: number;
  police?: boolean;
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
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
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
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createCoupe({ paint, model = 0, police }: CoupeOptions) {
  const materials = {
    paint: new THREE.MeshPhysicalMaterial({
      color: paint,
      metalness: 0.62,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x05070c,
      metalness: 0.7,
      roughness: 0.08,
      side: THREE.DoubleSide,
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
    }),
    stripe: new THREE.MeshStandardMaterial({
      color: police ? 0xdfe5ee : 0x0a0b0e,
      metalness: 0.2,
      roughness: 0.45,
    }),
    lamp: new THREE.MeshBasicMaterial({ map: lampTexture() }),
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
    box("paint", -1.7, side * 4.12, 3.4, 0.55, 0.3, 2.7, 0.1);

    box("black", 3.4, side * 5.1, 2.7, 0.3, 1.2, 0.2);
    box("chrome", 3.4, side * 5.95, 3, 0.75, 1.1, 0.85, 0.3);
    box("chrome", 0, side * 5.22, -2.25, 9, 0.18, 0.22, 0.08);
    box("chrome", -1.2, side * 5.3, 0.95, 1.1, 0.14, 0.22, 0.06);

    // Bolt-on arches cover the wide wheels.
    for (const x of [-7, 7]) {
      const arch = new THREE.Shape();
      arch.absarc(0, 0, 3.42, -0.12, Math.PI + 0.12, false);
      arch.absarc(0, 0, 2.88, Math.PI + 0.12, -0.12, true);
      const flare = new THREE.ExtrudeGeometry(arch, {
        depth: 1.25,
        bevelSize: 0.12,
        bevelThickness: 0.12,
        bevelSegments: 2,
        curveSegments: 18,
      });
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
    if (model > 0 && !police) {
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

  const group = new THREE.Group();
  for (const finish of Object.keys(parts) as Finish[]) {
    const mesh = new THREE.Mesh(
      mergeGeometries(parts[finish])!,
      materials[finish],
    );
    parts[finish].forEach((geometry) => geometry.dispose());
    mesh.castShadow = finish === "paint" || finish === "glass";
    group.add(mesh);
  }
  return { group, lamps: materials.lamp };
}

export function createWheel(side: number) {
  const wheel = new THREE.Group();
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x07070a,
    roughness: 0.75,
  });
  const alloy = new THREE.MeshStandardMaterial({
    color: 0x3a3d44,
    metalness: 1,
    roughness: 0.28,
  });
  const face = side * 1.04;
  const spokes = Array.from({ length: 5 }, (_, i) =>
    new THREE.BoxGeometry(3.5, 0.16, 0.34)
      .rotateY((i * Math.PI) / 5)
      .translate(0, face - side * 0.12, 0),
  );
  const lip = new THREE.TorusGeometry(1.82, 0.13, 8, 28)
    .rotateX(Math.PI / 2)
    .translate(0, face, 0);
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(2.65, 2.65, 2.1, 28),
    rubber,
  );
  tire.castShadow = true;
  wheel.add(tire, new THREE.Mesh(mergeGeometries([...spokes, lip])!, alloy));
  return wheel;
}

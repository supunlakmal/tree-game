import {
  AUTUMN,
  CANDY,
  CAVE,
  CLOUDS,
  CYBER,
  EGYPT,
  JAPAN,
  NORTH,
  REEF,
  SWAMP,
} from "./scenes";
import { aurora, glow, type Painter } from "./sky";

// What stands on the horizon of the places seen on the way. The panorama is
// 4096 wide for a full turn and is stretched, so round things are drawn twice
// as wide as tall. The sun is straight ahead at the start, around x = 2260.

const TAU = Math.PI * 2;
const SUN = 2260;

/** Height of the hills at a point. Meets itself after a full turn. */
export function ridge(x: number, layer: number) {
  const t = (x * Math.PI) / 2048 + layer * 6.8;
  return (
    516 +
    layer * 14 +
    7 * Math.sin(t * 9) +
    4 * Math.sin(t * 23) +
    2.4 * Math.sin(t * 56) +
    1.2 * Math.sin(t * 127) +
    0.6 * Math.sin(t * 311)
  );
}

function shape(ctx: Painter, color: string, points: [number, number][]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fill();
}

function oval(ctx: Painter, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, TAU);
  ctx.fill();
}

function sun(ctx: Painter, y: number, r: number, color: string, halo: string, size: number) {
  glow(ctx, SUN, y, size, halo);
  ctx.fillStyle = color;
  oval(ctx, SUN, y, r * 2, r);
}

/** A heap of round puffs with a flat foot, lit from above. */
function heap(ctx: Painter, x: number, y: number, size: number, [low, high]: string[]) {
  const puffs = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10 - 0.5;
    const r = size * (0.2 + 0.24 * Math.cos(t * 2.6) + Math.random() * 0.1);
    return [x + t * size * 3.2, y - r * 0.55, r];
  });
  for (const [color, lift, scale] of [
    [low, 0, 1],
    [high, -0.16, 0.86],
  ] as const) {
    ctx.fillStyle = color;
    for (const [px, py, r] of puffs)
      for (const wrap of [-4096, 0, 4096])
        oval(ctx, px + wrap, py + r * lift, r * 1.5 * scale, r * scale);
  }
}

function* candy(ctx: Painter) {
  // A wide rainbow of pastel bands.
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 9;
  ["#ff9db8", "#ffcf9a", "#fff3a8", "#a8f0c0", "#9fd0ff", "#cdaaff"].forEach(
    (color, i) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.ellipse(SUN, 530, 620 - i * 17, 190 - i * 8.5, 0, Math.PI, 0);
      ctx.stroke();
    },
  );
  ctx.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    yield;
    heap(ctx, Math.random() * 4096, 330 + Math.random() * 150, 22 + Math.random() * 34, [
      "#f5a9cfcc",
      "#fff0f6ee",
    ]);
  }
  // Ice cream mountains with cherries.
  for (let x = 120; x < 4096; x += 455) {
    const top = 448 + Math.random() * 18;
    const scoop = ["#ffe09a", "#a5e8c8", "#ff9fc2"][Math.floor(x / 455) % 3];
    shape(ctx, "#e0a86a", [[x - 120, 545], [x - 84, top + 32], [x + 84, top + 32], [x + 120, 545]]);
    ctx.fillStyle = scoop;
    oval(ctx, x, top + 34, 104, 34);
    for (let i = -4; i <= 4; i++) oval(ctx, x + i * 22, top + 50 + (i % 2 ? 7 : 1), 15, 11);
    ctx.fillStyle = "#e8274d";
    oval(ctx, x + 6, top - 4, 13, 6.5);
    yield;
  }
}

function* reef(ctx: Painter) {
  // Light falls in from the surface.
  glow(ctx, SUN, 240, 260, "#b8fff4");
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 4096;
    const wide = 12 + Math.random() * 46;
    const lean = (x - SUN) * 0.06;
    const ray = ctx.createLinearGradient(0, 230, 0, 500);
    ray.addColorStop(0, "#b8fff25a");
    ray.addColorStop(1, "#7fe8ff00");
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(x, 230);
    ctx.lineTo(x + wide, 230);
    ctx.lineTo(x + wide * 2.1 + lean, 500);
    ctx.lineTo(x - wide + lean, 500);
    ctx.fill();
    if (i % 8 === 0) yield;
  }
  // Schools of fish.
  for (let s = 0; s < 13; s++) {
    const [sx, sy] = [Math.random() * 4096, 350 + Math.random() * 130];
    const way = s % 2 ? 1 : -1;
    ctx.fillStyle = ["#ffd27a", "#bff3ff", "#ff9d7a"][s % 3] + "cc";
    for (let i = 0; i < 16; i++) {
      const x = sx + (Math.random() - 0.5) * 170;
      const y = sy + (Math.random() - 0.5) * 34;
      const r = 1.6 + Math.random() * 1.3;
      oval(ctx, x, y, r * 3.4, r);
      ctx.beginPath();
      ctx.moveTo(x - way * r * 2.6, y);
      ctx.lineTo(x - way * r * 5.4, y - r * 1.1);
      ctx.lineTo(x - way * r * 5.4, y + r * 1.1);
      ctx.fill();
    }
    yield;
  }
  // A whale in the distance.
  ctx.fillStyle = "#0b4a6c";
  oval(ctx, 1560, 418, 120, 20);
  shape(ctx, "#0b4a6c", [[1450, 416], [1382, 398], [1400, 416], [1380, 432], [1452, 424]]);
}

function* japan(ctx: Painter) {
  sun(ctx, 430, 19, "#fff3e2", "#ffd9c4", 150);
  // One great mountain with a cap of snow.
  const x = 1870;
  const side = (t: number) => 118 * t ** 1.9;
  const edge = (way: number, from: number, to: number) =>
    Array.from({ length: 24 }, (_, i) => {
      const t = from + ((to - from) * i) / 23;
      return [x + way * (26 + t * 440), 414 + side(t)] as [number, number];
    });
  shape(ctx, "#7d7cab", [...edge(-1, 1, 0), ...edge(1, 0, 1)]);
  const snow = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return [x + 168 - t * 336, 437 + (i % 2 ? 13 : 0) + 4 * Math.sin(i * 2.3)] as [number, number];
  });
  shape(ctx, "#fff6fa", [...edge(-1, 0.33, 0), ...edge(1, 0, 0.33), ...snow]);
  yield;
  // Long veils of mist.
  for (let i = 0; i < 46; i++) {
    ctx.fillStyle = "#fff0ee26";
    oval(ctx, Math.random() * 4096, 462 + Math.random() * 48, 160 + Math.random() * 220, 2 + Math.random() * 4);
  }
  yield;
}

/** Five roofs, one above the other. */
function pagoda(ctx: Painter, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x - size * 0.06, y - size * 1.2, size * 0.12, size * 0.3);
  for (let i = 0; i < 5; i++) {
    const wide = size * (0.95 - i * 0.13);
    const foot = y - i * size * 0.2;
    ctx.fillRect(x - wide * 0.5, foot - size * 0.2, wide, size * 0.2);
    shape(ctx, color, [
      [x - wide, foot - size * 0.13], [x - wide * 0.5, foot - size * 0.24],
      [x + wide * 0.5, foot - size * 0.24], [x + wide, foot - size * 0.13],
      [x + wide * 0.8, foot - size * 0.11], [x - wide * 0.8, foot - size * 0.11],
    ]);
  }
}

function* egypt(ctx: Painter) {
  sun(ctx, 442, 15, "#fffbe4", "#fff0b0", 190);
  for (const [x, size] of [
    [1720, 62], [1960, 84], [2560, 50], [3300, 70], [3560, 44], [380, 66], [620, 42], [1080, 52],
  ]) {
    const top = 536 - size;
    const half = size * 1.75;
    shape(ctx, "#eebf70", [[x, top], [x - half, 540], [x + half * 0.3, 540]]);
    shape(ctx, "#a9743a", [[x, top], [x + half * 0.3, 540], [x + half, 540]]);
    // Courses of stone.
    ctx.fillStyle = "#8a5c2c33";
    for (let y = top + 6; y < 540; y += 5) {
      const wide = ((y - top) / size) * half;
      ctx.fillRect(x - wide, y, wide * 2, 0.9);
    }
    yield;
  }
}

function* swamp(ctx: Painter) {
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = i % 2 ? "#a8c87a14" : "#5f8a5a1c";
    oval(ctx, Math.random() * 4096, 430 + Math.random() * 90, 150 + Math.random() * 260, 4 + Math.random() * 9);
    if (i % 12 === 0) yield;
  }
}

/** A bare, crooked tree in outline. */
function snag(ctx: Painter, x: number, y: number, tall: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  const grow = (px: number, py: number, angle: number, long: number, depth: number) => {
    const ex = px + Math.cos(angle) * long * 1.7;
    const ey = py + Math.sin(angle) * long;
    ctx.lineWidth = 0.5 + depth * 1.1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    if (!depth) return;
    for (const way of [-1, 1])
      grow(ex, ey, angle + way * (0.25 + Math.random() * 0.6), long * (0.55 + Math.random() * 0.25), depth - 1);
  };
  grow(x, y, -Math.PI / 2 + (Math.random() - 0.5) * 0.3, tall * 0.38, 4);
}

function* cave(ctx: Painter) {
  // Glowing veins in the rock.
  for (let i = 0; i < 34; i++) {
    let [x, y] = [Math.random() * 4096, 250 + Math.random() * 200];
    ctx.strokeStyle = i % 3 ? "#d04aff66" : "#3affe066";
    ctx.lineWidth = 1 + Math.random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 9; j++) {
      x += 10 + Math.random() * 38;
      y += (Math.random() - 0.45) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    if (i % 4 === 0) glow(ctx, x, y, 26, i % 3 ? "#c040ff" : "#2affe0");
    yield;
  }
  // Stone hangs from above, darker as it comes closer.
  for (const [color, count, long] of [
    ["#241146", 120, 190], ["#170a2e", 95, 225], ["#0b0518", 60, 250],
  ] as [string, number, number][]) {
    for (let i = 0; i < count; i++) {
      const x = ((i + Math.random()) / count) * 4096;
      const wide = 12 + Math.random() * 34;
      const tip = 262 + Math.random() ** 1.6 * long;
      shape(ctx, color, [[x - wide, 225], [x + wide, 225], [x + wide * 0.25, 225 + (tip - 225) * 0.6], [x, tip], [x - wide * 0.3, 225 + (tip - 225) * 0.55]]);
    }
    ctx.fillRect(0, 200, 4096, 50);
    yield;
  }
}

function* cloudland(ctx: Painter) {
  sun(ctx, 420, 20, "#fffdf0", "#fff4c8", 210);
  for (let i = 0; i < 20; i++) {
    heap(ctx, Math.random() * 4096, 330 + Math.random() * 110, 14 + Math.random() * 26, ["#dfeafcaa", "#ffffffdd"]);
    yield;
  }
  // Islands that float, each with a small castle.
  for (const [x, y, size] of [[1500, 420, 62], [2740, 400, 78], [3620, 436, 50], [420, 410, 66], [1010, 452, 36]]) {
    shape(ctx, "#9a86b8", [[x - size * 1.5, y], [x + size * 1.5, y], [x + size * 0.5, y + size * 0.5], [x + size * 0.1, y + size * 0.85], [x - size * 0.6, y + size * 0.45]]);
    ctx.fillStyle = "#8fd08a";
    oval(ctx, x, y, size * 1.55, size * 0.12);
    for (const [dx, tall] of [[-0.5, 0.4], [-0.15, 0.62], [0.22, 0.5], [0.52, 0.34]]) {
      const left = x + dx * size;
      ctx.fillStyle = "#fff6e6";
      ctx.fillRect(left, y - tall * size, size * 0.24, tall * size);
      shape(ctx, "#e8a83a", [[left - size * 0.05, y - tall * size], [left + size * 0.29, y - tall * size], [left + size * 0.12, y - (tall + 0.24) * size]]);
    }
    heap(ctx, x - size * 0.4, y + size * 0.62, size * 0.34, ["#d6e4fbee", "#ffffff"]);
    yield;
  }
}

function* autumn(ctx: Painter) {
  sun(ctx, 470, 17, "#fff0c0", "#ffb860", 200);
  // Layered cliffs with flat tops, and an arch here and there.
  for (const [shade, band, low, step] of [
    ["#c8603a", "#a34a30", 476, 290], ["#8f3d2a", "#743022", 494, 360],
  ] as [string, string, number, number][])
    for (let x = 0; x < 4096; x += step) {
      const top = low - 52 + Math.random() * 34;
      const wide = 62 + Math.random() * 74;
      shape(ctx, shade, [
        [x - wide - 26, 545], [x - wide - 6, top + 26], [x - wide, top + 4], [x - wide * 0.5, top],
        [x + wide * 0.6, top + 2], [x + wide, top + 9], [x + wide + 8, top + 30], [x + wide + 34, 545],
      ]);
      ctx.fillStyle = band;
      for (let y = top + 9; y < 530; y += 9) ctx.fillRect(x - wide + 2, y, wide * 2 - 6, 2.4);
      yield;
    }
  ctx.strokeStyle = "#2a1620";
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 26; i++) {
    const [x, y] = [SUN - 420 + Math.random() * 840, 380 + Math.random() * 60];
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 2);
    ctx.quadraticCurveTo(x - 4, y - 4, x, y);
    ctx.quadraticCurveTo(x + 4, y - 4, x + 9, y - 2);
    ctx.stroke();
  }
}

function* cyber(ctx: Painter) {
  glow(ctx, SUN, 500, 230, "#d8ff4a");
  // Smoke from fires that never went out.
  for (let i = 0; i < 7; i++) {
    const x = 200 + i * 590;
    for (let j = 0; j < 26; j++) {
      ctx.fillStyle = "#0a140d2e";
      oval(ctx, x + j * 7 + Math.random() * 20, 520 - j * 9, 16 + j * 4.5, 7 + j * 1.5);
    }
    yield;
  }
  // Towers with broken tops and a few lights left.
  for (let x = 0; x < 4096; x += 40) {
    const core = Math.max(0, Math.sin((x / 4096) * TAU * 4 + 1));
    const tall = 18 + Math.random() * 26 + core * (22 + Math.random() * 56);
    const wide = 24 + Math.random() * 16;
    const top = 530 - tall;
    shape(ctx, Math.random() < 0.5 ? "#14271a" : "#0e1d14", [
      [x, 560], [x, top + Math.random() * 12], [x + wide * 0.3, top], [x + wide * 0.45, top + 9 + Math.random() * 9],
      [x + wide * 0.7, top + 3], [x + wide, top + 14 * Math.random()], [x + wide, 560],
    ]);
    for (let row = top + 20; row < 536; row += 6)
      for (let col = x + 4; col < x + wide - 4; col += 6)
        if (Math.random() < 0.13) {
          ctx.fillStyle = Math.random() < 0.75 ? "#b8ff3a" : "#ff5a2a";
          ctx.fillRect(col, row, 2.6, 2);
        }
    if (x % 160 === 0) yield;
  }
}

function* north(ctx: Painter) {
  yield* aurora(ctx, 300, ["#8a4aff00", "#a65aff66", "#ff6ad000"], 1.4, 62);
  yield* aurora(ctx, 352, ["#38a8ff00", "#3affb0aa", "#2affc000"], 0, 84);
  yield* aurora(ctx, 412, ["#3affd000", "#7affa05c", "#2affc000"], 2.7, 48);
  // Sharp white peaks.
  for (let x = 40; x < 4096; x += 210) {
    const top = 462 + Math.random() * 30;
    const half = 120 + Math.random() * 60;
    shape(ctx, "#1c3550", [[x - half, 545], [x, top], [x + half, 545]]);
    shape(ctx, "#b9dcee", [[x - half * 0.3, top + (545 - top) * 0.3], [x, top], [x + half * 0.34, top + (545 - top) * 0.34], [x + half * 0.12, top + 17], [x - 4, top + 26], [x - half * 0.14, top + 15]]);
    yield;
  }
}

const behind: Record<number, (ctx: Painter) => Generator<undefined>> = {
  [CANDY]: candy,
  [REEF]: reef,
  [JAPAN]: japan,
  [EGYPT]: egypt,
  [SWAMP]: swamp,
  [CAVE]: cave,
  [CLOUDS]: cloudland,
  [AUTUMN]: autumn,
  [CYBER]: cyber,
  [NORTH]: north,
};

/** Between the sky and the hills. */
export function* paintBehind(ctx: Painter, world: number) {
  if (behind[world]) yield* behind[world](ctx);
}

/** In front of the hills. */
export function* paintFront(ctx: Painter, world: number): Generator<undefined> {
  if (world === JAPAN)
    for (const [x, size] of [[2430, 34], [1310, 26], [3500, 30], [500, 28]])
      pagoda(ctx, x, ridge(x, 1) + 6, size, "#4a4468");
  if (world === SWAMP)
    for (let x = 30; x < 4096; x += 58) {
      const layer = (x / 58) % 3 < 1 ? 2 : 1;
      snag(ctx, x + Math.random() * 30, ridge(x, layer) + 3, 30 + Math.random() * 42, layer > 1 ? "#0a1611" : "#172c20");
      yield;
    }
  if (world === CAVE)
    for (let x = 10; x < 4096; x += 46) {
      const teal = Math.random() < 0.35;
      const y = ridge(x, 2) + 4;
      if (Math.random() < 0.3) glow(ctx, x, y - 8, 26, teal ? "#2affe0" : "#c040ff");
      for (let i = 0; i < 4; i++) {
        const lean = (i - 1.5) * 9;
        const tall = 9 + Math.random() * 24;
        shape(ctx, teal ? ["#1f8f9a", "#4affe8"][i % 2] : ["#7a2aa8", "#e06aff"][i % 2], [
          [x + lean * 0.4 - 3, y], [x + lean - 3, y - tall * 0.8], [x + lean, y - tall], [x + lean + 3, y - tall * 0.8], [x + lean * 0.4 + 3, y],
        ]);
      }
      if (x % 184 < 46) yield;
    }
  if (world === CLOUDS) {
    // A sea of cloud takes the place of hills.
    for (const [y, low, high] of [
      [508, "#9fc0ea", "#e6effb"], [524, "#8fb0e0", "#cfe0f6"], [544, "#7d9fd4", "#b9d0ef"],
    ] as [number, string, string][]) {
      ctx.fillStyle = low;
      ctx.fillRect(0, y - 4, 4096, 200);
      for (let x = 0; x < 4096; x += 74) {
        heap(ctx, x + Math.random() * 40, y + 6, 16 + Math.random() * 20, [low, high]);
        if (x % 296 === 0) yield;
      }
    }
  }
  if (world === REEF)
    for (let x = 0; x < 4096; x += 26) {
      // Weed and bubbles.
      const y = ridge(x, 2) + 4;
      const tall = 12 + Math.random() * 30;
      ctx.strokeStyle = Math.random() < 0.3 ? "#1f7f74" : "#0a3c50";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 14, y - tall * 0.5, x + (Math.random() - 0.5) * 16, y - tall);
      ctx.stroke();
      ctx.fillStyle = "#c8fff866";
      if (x % 78 === 0) oval(ctx, x + Math.random() * 40, 300 + Math.random() * 200, 2.4, 1.2);
      if (x % 208 === 0) yield;
    }
}

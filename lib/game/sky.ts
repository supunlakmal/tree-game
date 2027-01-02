import { paintBehind, paintFront, ridge } from "./skies";
import { BEACH, CLOUDS, FOREST, HARBOUR, MARS, scenes } from "./scenes";

export type Painter = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

// The sky is drawn in a 4096 x 1024 full-dome space, but only this band of
// rows is stored, at three times the detail.
export const SKY = { latitude: 1024, top: 230, bottom: 570 };
const DETAIL = 3;

export function skySize(light: boolean) {
  const scale = light ? 0.5 : 1;
  // Whole strips only, so the lighter height is rounded down.
  const tall = Math.floor(((SKY.bottom - SKY.top) * DETAIL * scale) / SKY_STRIPS);
  return [4096 * scale, tall * SKY_STRIPS] as const;
}

/** Divides the height evenly. */
export const SKY_STRIPS = 12;

/** A canvas that works both on the page and in a worker. */
export function surface(width: number, height: number) {
  if (typeof document === "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    // Painted by the processor right away. Otherwise the browser puts the work
    // off until the picture is used, which would stall the game.
    return { canvas, ctx: canvas.getContext("2d", { willReadFrequently: true })! };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext("2d")! };
}

export function glow(
  ctx: Painter,
  x: number,
  y: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(2, 1);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  light.addColorStop(0, color + "cc");
  light.addColorStop(0.3, color + "44");
  light.addColorStop(1, color + "00");
  ctx.fillStyle = light;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

/**
 * Paints the sky of a scene, upside down as WebGL stores it. It pauses often,
 * so a browser without workers can spread the job over many frames.
 */
export function* paintSky(
  ctx: Painter,
  world: number,
  light = false,
): Generator<undefined> {
  const [width, height] = skySize(light);
  const tall = height / (SKY.bottom - SKY.top);
  ctx.setTransform(width / 4096, 0, 0, -tall, 0, SKY.bottom * tall);
  const sky = ctx.createLinearGradient(0, 275, 0, 520);
  for (const [i, color] of scenes[world].sky.entries())
    sky.addColorStop(i / 5, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 4096, 1024);
  const { stars = 2600 } = scenes[world];
  for (let i = 0; i < stars; i++) {
    if (i % 200 === 0) yield;
    const y = SKY.top + Math.random() * 215;
    const size = 0.35 + Math.random() ** 4 * 1.1;
    const fade = Math.min(1, (450 - y) / 90);
    ctx.fillStyle = "rgba(225,236,255," + (0.25 + Math.random() * 0.75) * fade + ")";
    ctx.beginPath();
    ctx.ellipse(Math.random() * 4096, y, size, size * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (world === 0 || world === 4) yield* drawClouds(ctx);
  if (world === FOREST) glow(ctx, 2260, 480, 170, "#fff3cf");
  if (world === 3)
    yield* aurora(ctx, 330, ["#6aa8ff00", "#54ffcc77", "#3fffa000"]);
  yield* paintBehind(ctx, world);
  if (world === 5) {
    ctx.save();
    ctx.translate(2260, 446);
    ctx.scale(2, 1);
    const planet = ctx.createRadialGradient(-19, -18, 2, 0, 0, 40);
    planet.addColorStop(0, "#ddfcff");
    planet.addColorStop(0.43, "#609ce7");
    planet.addColorStop(0.85, "#242356");
    planet.addColorStop(1, "#aaaaff");
    ctx.fillStyle = planet;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c3bbff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 65, 7, -0.35, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
  if (world === 2 || world === 4) {
    for (let x = 100; x < 4096; x += 500) {
      const peak = world === 4 ? 442 : 467;
      const half = world === 4 ? 28 : 0;
      ctx.fillStyle = world === 4 ? "#471927" : "#bb6539";
      ctx.beginPath();
      ctx.moveTo(x - 160, 540);
      ctx.lineTo(x - half, peak);
      ctx.lineTo(x + half, peak);
      ctx.lineTo(x + 155, 540);
      ctx.fill();
      ctx.fillStyle = world === 4 ? "#ff5412" : "#e7954e";
      ctx.beginPath();
      ctx.moveTo(x - half, peak);
      ctx.lineTo(x + half, peak);
      ctx.lineTo(x + 93, 540);
      ctx.lineTo(x + 30, 540);
      ctx.fill();
      if (world === 4) {
        for (let i = 0; i < 110; i++) {
          ctx.fillStyle = i % 2 ? "#ffd879" : "#ff5211";
          ctx.fillRect(
            x + Math.random() * 104 - 52,
            peak - 54 * Math.random() ** 2,
            2,
            1,
          );
        }
      }
    }
  }
  if (world === HARBOUR) {
    // Towers with warm windows, then a lit suspension bridge.
    for (let x = 0; x < 4096; x += 26) {
      const core = Math.max(0, Math.sin((x / 4096) * Math.PI * 6));
      const tall = 14 + Math.random() * 26 + core * (20 + Math.random() * 46);
      const y = 526 - tall;
      const wide = 15 + Math.random() * 10;
      ctx.fillStyle = Math.random() < 0.5 ? "#101c33" : "#16263f";
      ctx.fillRect(x, y, wide, tall + 40);
      if (tall > 60) ctx.fillRect(x + wide / 2 - 0.6, y - 10, 1.2, 10);
      for (let row = y + 3; row < 536; row += 4)
        for (let col = x + 2; col < x + wide - 3; col += 4)
          if (Math.random() < 0.38) {
            ctx.fillStyle = Math.random() < 0.8 ? "#ffcf87" : "#cfe6ff";
            ctx.globalAlpha = 0.45 + Math.random() * 0.55;
            ctx.fillRect(col, row, 2, 1.4);
          }
      ctx.globalAlpha = 1;
      yield;
    }
    for (const x of [620, 2000, 3380]) {
      ctx.strokeStyle = "#c9533a";
      ctx.fillStyle = "#c9533a";
      ctx.lineWidth = 1.2;
      ctx.fillRect(x - 260, 517, 520, 2.4);
      for (const side of [-1, 1]) {
        ctx.fillRect(x + side * 120 - 3, 462, 6, 70);
        ctx.beginPath();
        ctx.moveTo(x, 514);
        ctx.quadraticCurveTo(x + side * 70, 510, x + side * 120, 464);
        ctx.quadraticCurveTo(x + side * 170, 506, x + side * 260, 517);
        ctx.stroke();
      }
      ctx.fillStyle = "#ffe2a8";
      for (let i = -250; i <= 250; i += 20) ctx.fillRect(x + i, 515, 2.4, 1.2);
    }
  }
  if (world === MARS) {
    // A small pale sun and flat-topped mesas.
    glow(ctx, 2260, 452, 110, "#ffe9d0");
    ctx.fillStyle = "#fff6e8";
    ctx.beginPath();
    ctx.ellipse(2260, 452, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let x = 60; x < 4000; x += 330) {
      const top = 474 + Math.random() * 22;
      const wide = 50 + Math.random() * 80;
      ctx.fillStyle = "#a85a39";
      ctx.beginPath();
      ctx.moveTo(x - wide - 34, 540);
      ctx.lineTo(x - wide, top + 9);
      ctx.lineTo(x - wide + 7, top);
      ctx.lineTo(x + wide - 9, top);
      ctx.lineTo(x + wide, top + 8);
      ctx.lineTo(x + wide + 40, 540);
      ctx.fill();
      ctx.fillStyle = "#7d3e29";
      for (let band = 0; band < 3; band++)
        ctx.fillRect(x - wide + 3, top + 7 + band * 7, wide * 2 - 6, 1.6);
    }
    yield;
  }
  if (world === BEACH) {
    glow(ctx, 2260, 486, 190, "#fff0c8");
    ctx.fillStyle = "#fffbe8";
    ctx.beginPath();
    ctx.ellipse(2260, 486, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    // Far islands, then the sea with light glinting on it.
    for (let x = 200; x < 4000; x += 620) {
      ctx.fillStyle = "#5f9fae";
      ctx.beginPath();
      ctx.ellipse(x, 508, 90 + Math.random() * 90, 10 + Math.random() * 16, 0, Math.PI, 0);
      ctx.fill();
    }
    const sea = ctx.createLinearGradient(0, 506, 0, 548);
    sea.addColorStop(0, "#7fd0d2");
    sea.addColorStop(0.4, "#2ba3b4");
    sea.addColorStop(1, "#14748c");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 507, 4096, 200);
    for (let i = 0; i < 2600; i++) {
      const near = Math.random();
      const x =
        i % 3 ? Math.random() * 4096 : 2260 + (Math.random() - 0.5) * 260;
      ctx.fillStyle = i % 3 ? "#d8fbf655" : "#fff2c8cc";
      ctx.fillRect(x, 508 + near * 36, 3 + near * 12, 0.5 + near * 0.6);
    }
    yield;
  }
  for (let layer = 0; layer < 3; layer++) {
    // Only a strip of shore is left in front of the sea.
    if (world === BEACH && layer < 2) continue;
    if (world === CLOUDS) break;
    ctx.fillStyle = scenes[world].hills[layer];
    for (let x = 0; x < 4096; x++) {
      if (x % 512 === 0) yield;
      const y = ridge(x, layer);
      ctx.fillRect(x, y, 1, 600);
      // Rows of pines, taller and darker as they come closer.
      if (world !== FOREST || x % (5 + layer * 3)) continue;
      const tall = (9 + layer * 7) * (0.6 + Math.random() * 0.7);
      for (let tier = 0; tier < 4; tier++) {
        const tip = y - tall * (1 - tier * 0.2);
        const half = (2.5 + layer * 1.6) * (0.6 + tier * 0.4);
        ctx.beginPath();
        ctx.moveTo(x, tip);
        ctx.lineTo(x - half, tip + tall * 0.36);
        ctx.lineTo(x + half, tip + tall * 0.36);
        ctx.fill();
      }
    }
    if (world === FOREST) {
      // Mist pools between the rows.
      const mist = ctx.createLinearGradient(0, 500 + layer * 14, 0, 534 + layer * 14);
      mist.addColorStop(0, "#dfead000");
      mist.addColorStop(1, "#dfead0" + (layer < 2 ? "88" : "22"));
      ctx.fillStyle = mist;
      ctx.fillRect(0, 500 + layer * 14, 4096, 80);
    }
  }
  yield* paintFront(ctx, world);
  if (world === 1) {
    for (let x = 0; x < 4096; x += 30) {
      if (x % 240 === 0) yield;
      const y = 455 + Math.random() * 90;
      ctx.fillStyle = "#140f36";
      ctx.fillRect(x, y, 29, 190);
      for (let row = y + 4; row < 550; row += 6)
        for (let col = x + 3; col < x + 27; col += 6) {
          if (Math.random() < 0.4) {
            ctx.fillStyle = x % 60 ? "#ef58c1" : "#64e8ff";
            ctx.fillRect(col, row, 3, 2);
          }
        }
    }
  }
}

/** A translucent curtain of northern lights. */
export function* aurora(
  ctx: Painter,
  height: number,
  colors: string[],
  phase = 0,
  tall = 65,
): Generator<undefined> {
  for (let x = 0; x < 4096; x += 2) {
    if (x % 128 === 0) yield;
    const t = ((x / 4096) * Math.PI * 2) + phase;
    const top = height + 24 * Math.sin(t * 6) + 11 * Math.sin(t * 16);
    const band = ctx.createLinearGradient(0, top - tall, 0, top + tall);
    band.addColorStop(0, colors[0]);
    band.addColorStop(0.8, colors[1]);
    band.addColorStop(1, colors[2]);
    ctx.fillStyle = band;
    ctx.globalAlpha = 0.58 + Math.random() * 0.42;
    ctx.fillRect(x, top - tall, 2, tall * 2);
  }
  ctx.globalAlpha = 1;
}

// Long, soft bands of cloud, lit from below near the horizon.
function* drawClouds(ctx: Painter) {
  const puff = (color: string) => {
    const { canvas, ctx: c } = surface(64, 64);
    const soft = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    soft.addColorStop(0, color);
    soft.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = soft;
    c.fillRect(0, 0, 64, 64);
    return canvas;
  };
  const dark = puff("#170d1cff");
  const lit = puff("#ff5a2aff");
  for (let i = 0; i < 95; i++) {
    if (i % 4 === 0) yield;
    const height = Math.random();
    const x = Math.random() * 4096;
    const y = 498 - height * 95;
    const length = 90 + Math.random() * 330;
    for (let j = 0; j < 16; j++) {
      const w = length * (0.25 + Math.random() * 0.5);
      const h = 2 + Math.random() * 6 * (0.5 + height);
      const left = x + (Math.random() - 0.5) * length - w / 2;
      const top = y + (Math.random() - 0.5) * 6;
      // Draw across the seam so the panorama wraps cleanly.
      for (const wrap of [-4096, 0, 4096]) {
        ctx.globalAlpha = 0.24;
        ctx.drawImage(dark, left + wrap, top, w, h);
        ctx.globalAlpha = 0.2 * (1 - height);
        ctx.drawImage(lit, left + wrap, top + h * 0.45, w, h * 0.6);
      }
    }
  }
  ctx.globalAlpha = 1;
}

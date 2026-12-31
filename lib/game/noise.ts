import { worlds } from "./arcade";
import * as THREE from "three";

// The sky is drawn in a 4096 x 1024 full-dome space, but only this band of
// rows is stored, at three times the detail.
export const SKY = { latitude: 1024, top: 230, bottom: 570 };
const DETAIL = 3;

// Tileable value noise: every octave wraps at the edge of the texture.
function tileNoise(size: number, cells: number) {
  const grid = Float32Array.from({ length: cells * cells }, Math.random);
  return (x: number, y: number) => {
    const u = (x / size) * cells;
    const v = (y / size) * cells;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const s = (u - i) ** 2 * (3 - 2 * (u - i));
    const t = (v - j) ** 2 * (3 - 2 * (v - j));
    const at = (a: number, b: number) =>
      grid[(b % cells) * cells + (a % cells)];
    return (
      (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) +
      (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
    );
  };
}

export function createGroundMaps() {
  const size = 512;
  const shades = new Uint8Array(size * size * 4);
  const surfaces = new Uint8Array(size * size * 4);
  const octaves = [7, 19, 40, 80, 170].map((cells) => tileNoise(size, cells));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [a, b, c, d, e] = octaves.map((octave) => octave(x, y));
      const i = (y * size + x) * 4;
      const pool = a * 0.55 + b * 0.3 + c * 0.15;
      const wet = Math.min(1, Math.max(0, (0.56 - pool) / 0.12));
      const grit = c * 0.25 + d * 0.35 + e * 0.4;
      // Bump reads red, roughness reads green.
      surfaces[i] = 255 * (0.25 + 0.6 * grit * (1 - wet * 0.92));
      surfaces[i + 1] = 255 * (0.4 + (1 - wet) * (0.35 + 0.25 * grit));
      surfaces[i + 3] = shades[i + 3] = 255;
      shades.fill(255 * (0.45 + 0.5 * grit) * (1 - wet * 0.45), i, i + 3);
    }
  const [shade, surface] = [shades, surfaces].map((data) => {
    const texture = new THREE.DataTexture(data, size, size);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(48, 24);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipMapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  });
  return { shade, surface };
}

export function createMoonTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  const glow = c.createRadialGradient(128, 128, 20, 128, 128, 128);
  glow.addColorStop(0, "#c9d6ff66");
  glow.addColorStop(0.35, "#9fb2e62b");
  glow.addColorStop(1, "#7f97d000");
  c.fillStyle = glow;
  c.fillRect(0, 0, 256, 256);
  c.beginPath();
  c.arc(128, 128, 34, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = "#e4e6ea";
  c.fillRect(0, 0, 256, 256);
  // Dark seas, then small craters.
  const spots = [
    [116, 114, 13],
    [136, 108, 9],
    [142, 122, 8],
    [112, 134, 10],
    [128, 142, 6],
  ];
  c.filter = "blur(2px)";
  for (const [x, y, r] of spots) {
    c.fillStyle = "#9096a48c";
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.filter = "none";
  for (let i = 0; i < 70; i++) {
    c.fillStyle = i % 2 ? "#ffffff44" : "#7a80904a";
    c.beginPath();
    c.arc(
      94 + Math.random() * 68,
      94 + Math.random() * 68,
      Math.random() * 2.6,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createNightSkyTexture(world: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = (SKY.bottom - SKY.top) * DETAIL;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, DETAIL, 0, -SKY.top * DETAIL);
  const sky = ctx.createLinearGradient(0, 275, 0, 520);
  for (const [i, color] of worlds[world].sky.entries())
    sky.addColorStop(i / 5, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 4096, 1024);
  for (let i = 0; i < 2600; i++) {
    const y = SKY.top + Math.random() * 215;
    const size = 0.35 + Math.random() ** 4 * 1.1;
    const fade = Math.min(1, (450 - y) / 90);
    ctx.fillStyle = "rgba(225,236,255," + (0.25 + Math.random() * 0.75) * fade + ")";
    ctx.beginPath();
    ctx.ellipse(Math.random() * 4096, y, size, size * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (world === 0 || world === 4) drawClouds(ctx);
  if (world === 3) {
    // Translucent curtains of aurora.
    for (let x = 0; x < 4096; x += 2) {
      const top = 330 + 24 * Math.sin(x / 115) + 11 * Math.sin(x / 40);
      const band = ctx.createLinearGradient(0, top - 65, 0, top + 72);
      band.addColorStop(0, "#6aa8ff00");
      band.addColorStop(0.8, "#54ffcc77");
      band.addColorStop(1, "#3fffa000");
      ctx.fillStyle = band;
      ctx.globalAlpha = 0.58 + Math.random() * 0.42;
      ctx.fillRect(x, top - 65, 2, 137);
    }
    ctx.globalAlpha = 1;
  }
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
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = worlds[world].hills[layer];
    for (let x = 0; x < 4096; x++) {
      const t = (x * Math.PI) / 2048 + layer * 6.8;
      const y =
        516 +
        layer * 14 +
        7 * Math.sin(t * 9) +
        4 * Math.sin(t * 23) +
        2.4 * Math.sin(t * 56) +
        1.2 * Math.sin(t * 127) +
        0.6 * Math.sin(t * 311);
      ctx.fillRect(x, y, 1, 600);
    }
  }
  if (world === 1) {
    for (let x = 0; x < 4096; x += 30) {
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
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Long, soft bands of cloud, lit from below near the horizon.
function drawClouds(ctx: CanvasRenderingContext2D) {
  const puff = (color: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const c = canvas.getContext("2d")!;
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

import { worlds } from "./arcade";
import * as THREE from "three";

export function createNoiseMap() {
  const data = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < data.length; i += 4) {
    const grain = 55 + Math.random() * 200;
    data.fill(grain, i, i + 3);
    data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, 256, 256);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(24, 12);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createNightSkyTexture(world: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 275, 0, 520);
  for (const [i, color] of worlds[world].sky.entries())
    sky.addColorStop(i / 5, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 4096, 1024);
  for (let i = 0; i < 3300; i++) {
    ctx.fillStyle = "rgba(230,245,255," + Math.random() * 0.85 + ")";
    ctx.fillRect(
      Math.random() * 4096,
      Math.random() * 422,
      Math.random() * 3,
      1,
    );
  }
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
  ctx.save();
  ctx.translate(2260, 446);
  ctx.scale(2, 1);
  const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 85);
  glow.addColorStop(0, "#ffe6bc77");
  glow.addColorStop(1, "#ffffff00");
  ctx.fillStyle = glow;
  ctx.fillRect(-85, -85, 170, 170);
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, 2 * Math.PI);
  ctx.fillStyle = "#fff5d9";
  ctx.fill();
  if (world === 5) {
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
  }
  ctx.restore();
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
    ctx.fillStyle = ["#834758", "#492e48", "#252339"][layer];
    for (let x = 0; x < 4096; x++) {
      const t = (x * Math.PI) / 2048 + layer * 6.8;
      const y =
        516 +
        layer * 14 +
        11 * Math.sin(t * 9) +
        6 * Math.sin(t * 23) +
        4 * Math.sin(t * 56) +
        2 * Math.sin(t * 127) +
        Math.random() * 0.8;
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

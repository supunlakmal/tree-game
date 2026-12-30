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

export function createNightSkyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 275, 0, 520);
  for (const [i, color] of [
    "#030915",
    "#09182e",
    "#183354",
    "#565075",
    "#cd6260",
    "#ffad68",
  ].entries())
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
  ctx.restore();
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
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

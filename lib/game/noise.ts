import * as THREE from "three";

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

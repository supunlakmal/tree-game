import * as THREE from "three";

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

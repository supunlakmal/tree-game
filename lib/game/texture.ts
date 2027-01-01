import * as THREE from "three";

/** Draws a texture, or returns null on the server where nothing is shown. */
export function paintTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  return new THREE.CanvasTexture(canvas);
}

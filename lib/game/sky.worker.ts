import { SKY_SIZE, SKY_STRIPS, paintSky, surface } from "./sky";

// Paints the next sky away from the page, so driving never stutters.
self.onmessage = async ({ data: index }: MessageEvent<number>) => {
  const [width, height] = SKY_SIZE;
  const { canvas, ctx } = surface(width, height);
  for (const _ of paintSky(ctx, index)) void _;
  // Strips, because one big picture takes too long to hand to the GPU.
  const tall = height / SKY_STRIPS;
  const strips = await Promise.all(
    Array.from({ length: SKY_STRIPS }, (_, i) =>
      createImageBitmap(canvas, 0, i * tall, width, tall),
    ),
  );
  self.postMessage({ index, strips }, { transfer: strips });
};

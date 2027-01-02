"use client";

import { useEffect, useRef } from "react";

/** The home picture, with a little depth and embers drifting past. */
export default function MenuScene() {
  const scene = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = canvas.current!.getContext("2d")!;
    const embers = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: 0.6 + Math.random() ** 3 * 2.6,
      speed: 0.02 + Math.random() * 0.06,
      phase: Math.random() * 7,
    }));
    const aim = { x: 0, y: 0 };
    const at = { x: 0, y: 0 };
    const point = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      aim.x = event.clientX / window.innerWidth - 0.5;
      aim.y = event.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", point);
    let last = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // The picture can be gone just before this effect is cleaned up.
      if (!canvas.current || !scene.current) return;
      const { clientWidth: w, clientHeight: h } = canvas.current;
      if (canvas.current.width !== w || canvas.current.height !== h)
        Object.assign(canvas.current, { width: w, height: h });
      at.x += (aim.x - at.x) * (1 - Math.exp(-3 * dt));
      at.y += (aim.y - at.y) * (1 - Math.exp(-3 * dt));
      scene.current.style.setProperty("--x", (-at.x * 22).toFixed(2) + "px");
      scene.current.style.setProperty("--y", (-at.y * 12).toFixed(2) + "px");
      context.clearRect(0, 0, w, h);
      context.globalCompositeOperation = "lighter";
      for (const ember of embers) {
        ember.y -= ember.speed * dt;
        ember.x -= ember.speed * 0.9 * dt;
        if (ember.y < -0.02 || ember.x < -0.02) {
          ember.x = 0.25 + Math.random();
          ember.y = 0.7 + Math.random() * 0.35;
        }
        const glow = 0.35 + 0.35 * Math.sin(now / 300 + ember.phase);
        const x = (ember.x + Math.sin(now / 1700 + ember.phase) * 0.012) * w;
        context.fillStyle = "rgba(255,110,50," + glow.toFixed(2) + ")";
        context.beginPath();
        // Nearer embers are larger and shift further with the pointer.
        context.arc(
          x - at.x * ember.size * 34,
          ember.y * h - at.y * ember.size * 20,
          ember.size,
          0,
          7,
        );
        context.fill();
      }
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", point);
    };
  }, []);

  return (
    <div className="scene" ref={scene} aria-hidden>
      <div className="scene__depth">
        <div className="scene__shot">
          <i />
          <i />
        </div>
      </div>
      <canvas ref={canvas} />
    </div>
  );
}

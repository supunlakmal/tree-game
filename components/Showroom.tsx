"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createBrake, createCoupe, createWheel } from "@/lib/game/coupe";

/** The chosen car on a turntable. Drag to turn it. */
export default function Showroom({
  model,
  paint,
}: {
  model: number;
  paint: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<{ show: (model: number, paint: string) => void }>(null);

  useEffect(() => {
    const element = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // The flat pictures below still show each car.
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    element.append(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 2, 1, 200);
    camera.up.set(0, 0, 1);
    camera.position.set(46, 0, 13);
    camera.lookAt(0, 0, 0.3);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const reflections = pmrem.fromScene(room, 0.03);
    pmrem.dispose();
    room.dispose();
    scene.environment = reflections.texture;
    scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight(0xffd9bd, 2.6);
    key.position.set(20, -30, 40);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(1024);
    key.shadow.radius = 6;
    Object.assign(key.shadow.camera, {
      left: -20,
      right: 20,
      top: 20,
      bottom: -20,
      near: 10,
      far: 100,
    });
    const rim = new THREE.DirectionalLight(0xff4a2c, 3.2);
    rim.position.set(-34, 26, 14);
    scene.add(key, rim);

    const table = new THREE.Group();
    scene.add(table);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(16.5, 17, 0.7, 72).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x14171f,
        metalness: 0.75,
        roughness: 0.24,
      }),
    );
    disc.position.z = -4.35;
    disc.receiveShadow = true;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(16.7, 0.09, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xff442c }),
    );
    ring.position.z = -4;
    table.add(disc, ring);

    const clear = (object: THREE.Object3D) =>
      object.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        part.geometry.dispose();
        for (const value of Object.values(part.material))
          if (value instanceof THREE.Texture) value.dispose();
        part.material.dispose();
      });
    let car: THREE.Group | null = null;
    let drop = 0;
    stage.current = {
      show(nextModel, nextPaint) {
        if (car) {
          table.remove(car);
          clear(car);
        }
        car = new THREE.Group();
        car.add(
          createCoupe({ model: nextModel, paint: nextPaint, detail: true })
            .group,
        );
        for (const side of [-1, 1])
          for (const x of [-7, 7]) {
            const wheel = createWheel(side, true);
            const brake = createBrake(side);
            wheel.position.set(x, side * 5.05, -1.35);
            brake.position.copy(wheel.position);
            car.add(wheel, brake);
          }
        table.add(car);
        drop = still ? 0 : 1;
      },
    };

    let angle = -0.75;
    let speed = still ? 0 : 0.35;
    let dragged: number | null = null;
    const down = (event: PointerEvent) => {
      dragged = event.clientX;
      element.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (dragged === null) return;
      const change = (event.clientX - dragged) * 0.012;
      dragged = event.clientX;
      angle += change;
      speed = THREE.MathUtils.clamp(change * 40, -4, 4);
    };
    const release = () => (dragged = null);
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);

    const fit = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = element;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
    });
    fit.observe(element);

    const clock = new THREE.Clock();
    let frame = requestAnimationFrame(function draw() {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (dragged === null) {
        speed += ((still ? 0 : 0.35) - speed) * (1 - Math.exp(-1.8 * dt));
        angle += speed * dt;
      }
      table.rotation.z = angle;
      if (car) {
        // A new car settles onto its springs.
        drop *= Math.exp(-5 * dt);
        car.position.z = drop * 3.2 * Math.abs(Math.cos((1 - drop) * 7));
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(draw);
    });

    return () => {
      cancelAnimationFrame(frame);
      fit.disconnect();
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", release);
      element.removeEventListener("pointercancel", release);
      stage.current = null;
      clear(scene);
      key.shadow.dispose();
      reflections.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => stage.current?.show(model, paint), [model, paint]);

  return <div className="showroom" ref={host} aria-hidden />;
}

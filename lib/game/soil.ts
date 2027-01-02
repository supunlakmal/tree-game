import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

import { exactPicture } from "./picture";

/** Patterns for the ground, made by the graphics card from noise. */
export const soils = [
  "earth",
  "sand",
  "snow",
  "rock",
  "street",
  "crater",
  "sugar",
] as const;
export type Soil = (typeof soils)[number];

/** How often the pattern goes around the planet, and from pole to pole. */
const REPEAT = [48, 24] as const;

const fragmentShader = `
  uniform int uKind;
  uniform float uWet;
  varying vec2 vUv;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  // Every noise wraps at the edge, so the pattern has no seams.
  float noise(vec2 p, float n) {
    p *= n;
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(mod(i, n)), hash(mod(i + vec2(1.0, 0.0), n)), f.x),
      mix(hash(mod(i + vec2(0.0, 1.0), n)), hash(mod(i + 1.0, n)), f.x), f.y);
  }
  float layers(vec2 p, float n) {
    return noise(p, n) * 0.5 + noise(p, n * 2.0) * 0.27
      + noise(p, n * 4.0) * 0.15 + noise(p, n * 8.0) * 0.08;
  }
  // Distance to the nearest point, and to the edge between two of them.
  vec2 cells(vec2 p, float n) {
    p *= n;
    vec2 i = floor(p), f = fract(p);
    float a = 9.0, b = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 q = mod(i + o, n);
      vec2 r = o + vec2(hash(q), hash(q + 41.3)) * 0.9 - f;
      float d = length(r);
      if (d < a) { b = a; a = d; } else b = min(b, d);
    }
    return vec2(a, b - a);
  }
  void main() {
    vec2 p = vUv;
    float fine = layers(p, 90.0);
    float mid = layers(p, 22.0);
    float wide = layers(p, 5.0);
    float height, rough, shade;
    float limit = mix(0.28, 0.5, uWet);
    float pool = uWet > 0.0
      ? smoothstep(limit + 0.045, limit - 0.045, wide + (mid - 0.5) * 0.12) : 0.0;
    if (uKind == 1) {
      // Sand: ripples drawn by the wind, over soft dunes.
      vec2 bend = p + (vec2(noise(p, 7.0), noise(p + 0.37, 7.0)) - 0.5) * 0.09;
      float wave = 0.5 + 0.5 * sin(6.2832 * (bend.x * 6.0 + bend.y * 30.0));
      float calm = smoothstep(0.35, 0.65, layers(p + 0.21, 4.0));
      height = 0.3 + wave * wave * 0.34 * calm + fine * 0.14 + wide * 0.3;
      rough = 0.86 + fine * 0.14;
      shade = 0.56 + wave * 0.1 * calm + fine * 0.16 + wide * 0.14;
    } else if (uKind == 2) {
      // Snow: smooth drifts with a few grains that sparkle.
      float drift = layers(p + mid * 0.02, 6.0);
      height = drift * 0.75 + fine * 0.13;
      rough = 0.62 + fine * 0.3 - smoothstep(0.78, 0.95, noise(p, 300.0)) * 0.2;
      shade = 0.66 + drift * 0.2 + fine * 0.08;
    } else if (uKind == 3) {
      // Rock: plates with dark cracks between them.
      vec2 bend = p + (vec2(noise(p, 16.0), noise(p + 0.37, 16.0)) - 0.5) * 0.03;
      vec2 big = cells(bend, 9.0);
      vec2 small = cells(bend + 0.5, 27.0);
      float crack = smoothstep(0.0, 0.11, big.y) * (0.7 + 0.3 * smoothstep(0.0, 0.14, small.y));
      height = crack * (0.5 + mid * 0.32) + fine * 0.16;
      rough = 0.9 - crack * 0.24 + fine * 0.12;
      shade = (0.34 + crack * 0.36) * (0.75 + mid * 0.5);
    } else if (uKind == 4) {
      // Street: fine stones, patches of newer tar and thin cracks.
      float patchy = smoothstep(0.5, 0.53, layers(p + 0.63, 6.0));
      float crack = smoothstep(0.0, 0.03, cells(p + mid * 0.03, 5.0).y);
      height = fine * 0.3 + 0.3 * crack + patchy * 0.06;
      rough = 0.74 + fine * 0.2 - patchy * 0.1;
      shade = (0.56 + fine * 0.26 - patchy * 0.14) * (0.55 + crack * 0.45);
    } else if (uKind == 5) {
      // Craters of three sizes on dust.
      height = 0.45 + mid * 0.2 + fine * 0.1;
      shade = 0.6 + mid * 0.18 + fine * 0.1;
      for (int i = 0; i < 3; i++) {
        float n = float(5 + i * 9);
        float d = cells(p + float(i) * 0.31, n).x;
        float rim = smoothstep(0.36, 0.28, d) * smoothstep(0.17, 0.27, d);
        float bowl = smoothstep(0.28, 0.1, d);
        float deep = 1.0 / float(i + 1);
        height += (rim * 0.3 - bowl * 0.3) * deep;
        shade += (rim * 0.12 - bowl * 0.14) * deep;
      }
      rough = 0.9 + fine * 0.1;
    } else if (uKind == 6) {
      // Sugar: round grains on smooth icing.
      float grain = smoothstep(0.42, 0.2, cells(p, 64.0).x);
      height = wide * 0.5 + grain * 0.2;
      rough = 0.6 - grain * 0.25 + fine * 0.1;
      shade = 0.68 + wide * 0.16 + grain * 0.08;
    } else {
      // Earth: clods and pebbles.
      float stone = smoothstep(0.34, 0.12, cells(p, 34.0).x) * step(0.52, mid);
      height = mid * 0.45 + fine * 0.32 + stone * 0.2;
      rough = 0.8 + fine * 0.2 - stone * 0.15;
      shade = 0.38 + fine * 0.38 + mid * 0.2 + stone * 0.1;
    }
    // Standing water is flat, dark and shiny.
    height = mix(height, 0.3, pool * 0.94);
    rough = mix(rough, 0.13, pool);
    shade *= 1.0 - pool * 0.45;
    gl_FragColor = vec4(height, rough, shade, pool);
  }
`;

export class SoilMaker {
  private readonly quad: FullScreenQuad;
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { uKind: { value: 0 }, uWet: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly size: number,
  ) {
    this.quad = new FullScreenQuad(this.material);
  }

  /** Red is height, green roughness, blue shade and alpha standing water. */
  make(soil: Soil, wet: number) {
    const target = new THREE.WebGLRenderTarget(this.size, this.size, {
      ...exactPicture(this.renderer),
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipMapLinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 4,
    });
    target.texture.repeat.set(...REPEAT);
    this.material.uniforms.uKind.value = soils.indexOf(soil);
    this.material.uniforms.uWet.value = wet;
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
    this.renderer.setRenderTarget(before);
    return target;
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}

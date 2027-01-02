import * as THREE from "three";
import type { Outfit } from "./scenes";

const patterns = ["lines", "frost", "cracks", "dust"] as const;

/** An outfit as numbers, so one can fade into another. */
export class Wear {
  readonly accent = new THREE.Color();
  readonly stripe = new THREE.Color();
  readonly wheel = new THREE.Color();
  glow = 0;
  /** How strong each pattern is. */
  readonly mix = new THREE.Vector4();

  constructor(outfit?: Outfit) {
    if (!outfit) return;
    this.accent.set(outfit.accent);
    this.stripe.set(outfit.stripe);
    this.wheel.set(outfit.wheel);
    this.glow = outfit.glow;
    if (outfit.pattern)
      this.mix.setComponent(patterns.indexOf(outfit.pattern), 1);
  }
  copy(other: Wear) {
    return this.lerp(other, other, 1);
  }
  lerp(from: Wear, to: Wear, t: number) {
    this.accent.lerpColors(from.accent, to.accent, t);
    this.stripe.lerpColors(from.stripe, to.stripe, t);
    this.wheel.lerpColors(from.wheel, to.wheel, t);
    this.glow = THREE.MathUtils.lerp(from.glow, to.glow, t);
    this.mix.lerpVectors(from.mix, to.mix, t);
    return this;
  }
}

/**
 * Draws the pattern over the paint. One shader does all of them, so changing
 * clothes never builds a new one.
 */
export function wearable(material: THREE.MeshPhysicalMaterial, wear: Wear) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAccent = { value: wear.accent };
    shader.uniforms.uMix = { value: wear.mix };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vSpot;\nvarying float vFlat;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSpot = position;\nvFlat = normal.z;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vSpot;
        varying float vFlat;
        uniform vec3 uAccent;
        uniform vec4 uMix;
        float hash3(vec3 p) {
          p = fract(p * 0.3183 + vec3(0.1, 0.17, 0.13));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float cloudy(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x),
                mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
                mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }
        float streak(float d, float w) {
          float soft = fwidth(d) + 0.001;
          return 1.0 - smoothstep(w, w + soft, abs(d));
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float rough = cloudy(vSpot * 1.3) * 0.65 + cloudy(vSpot * 4.1) * 0.35;
        // Frost settles on whatever faces the sky, in patches.
        float frost = uMix.y * smoothstep(0.66, 1.05, abs(vFlat) * 0.75 + rough * 0.55)
          * step(0.6, vSpot.z) * 0.85;
        float dusty = uMix.w * 0.8
          * smoothstep(1.3, -2.2, vSpot.z + (rough - 0.5) * 3.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent * (0.75 + 0.3 * rough), dusty);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.94, 1.0), frost);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.85, max(frost, dusty));`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - max(frost, dusty);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float side = step(4.3, abs(vSpot.y)) * step(vSpot.z, 2.4);
        float top = step(0.6, abs(vFlat)) * step(1.5, vSpot.z);
        float lines = side * max(streak(vSpot.z - 0.55, 0.055), streak(vSpot.z + 1.95, 0.05))
          + top * streak(abs(vSpot.y) - 2.75, 0.055);
        float crack = streak(cloudy(vSpot * 0.62 + 3.0) - 0.5, 0.012);
        crack *= smoothstep(2.6, 0.2, vSpot.z);
        totalEmissiveRadiance += uAccent
          * (min(1.0, lines) * 2.8 * uMix.x + min(1.0, crack) * 2.6 * uMix.z);`,
      );
  };
}

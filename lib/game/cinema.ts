import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { brightPicture } from "./picture";
import type { PortalPass } from "./portal";

// Turns the drawn world into the final picture, as a camera and a film lab
// would. It reads the simulation and never changes it.

/** Sizes of the glow, each half the one before. The first is a quarter. */
const GLOWS = 5;
/** A shutter that stays open about half of a 60th of a second. */
const SHUTTER = 1 / 110;

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
/** From the depth of a pixel back to where it is, as the camera sees it. */
const place = `
  uniform sampler2D tDepth;
  uniform vec2 uLens;
  uniform vec2 uRange;
  vec3 placeOf(vec2 uv, float depth) {
    float z = uRange.x * uRange.y / ((uRange.y - uRange.x) * depth - uRange.y);
    return vec3((uv * 2.0 - 1.0) * uLens * -z, z);
  }
`;
const grain = `
  float dither(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }
`;

type Uniforms = Record<string, { value: unknown }>;
const pass = (uniforms: Uniforms, fragmentShader: string, add = false) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    transparent: add,
    blending: add ? THREE.AdditiveBlending : THREE.NoBlending,
  });

const buffer = (options: THREE.RenderTargetOptions = {}) =>
  new THREE.WebGLRenderTarget(1, 1, { ...options, depthBuffer: false });

/** Everything that changes from place to place or from moment to moment. */
export interface Film {
  /** Tint of the dark and of the light parts. */
  low: THREE.Color;
  high: THREE.Color;
  contrast: number;
}

export class Cinema {
  /** What costs time and can be left out on slow devices. */
  readonly use = { glow: true, shade: true, shafts: true, motion: true };
  /** The world as drawn, brighter than a screen can show. */
  readonly target: THREE.WebGLRenderTarget;
  /** Strength of the glow around lights. */
  glow = 0.3;
  /** Streaks towards the edges at high speed. */
  blur = 0;
  split = 0;
  /** Where the sun or moon stands, and its light in the haze. */
  readonly sun = new THREE.Vector3(1, 0, 0);
  readonly rays = new THREE.Color(0);
  readonly film: Film = {
    low: new THREE.Color(0),
    high: new THREE.Color(1, 1, 1),
    contrast: 0,
  };

  private readonly glows: THREE.WebGLRenderTarget[];
  private readonly shade = [0, 1].map(() => buffer());
  private readonly shafts = [0, 1].map(() => buffer());
  private readonly quad = new FullScreenQuad();
  private readonly bright: THREE.ShaderMaterial;
  private readonly shrink: THREE.ShaderMaterial;
  private readonly grow: THREE.ShaderMaterial;
  private readonly corners: THREE.ShaderMaterial;
  private readonly smooth: THREE.ShaderMaterial;
  private readonly beams: THREE.ShaderMaterial;
  private readonly final: THREE.ShaderMaterial;
  private time = 0;
  private started = false;
  private readonly lens = new THREE.Vector2();
  private readonly range = new THREE.Vector2();
  private readonly back = new THREE.Matrix4();
  private readonly before = new THREE.Matrix4();
  private readonly scratch = new THREE.Matrix4();
  private readonly toCar = new THREE.Matrix4();
  private readonly point = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly view: PortalPass,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly planet: THREE.Object3D,
    private readonly car: THREE.Object3D,
    /** Phones keep to what needs no depth. */
    private readonly phone: boolean,
  ) {
    const bright = brightPicture(renderer);
    this.glows = Array.from({ length: GLOWS }, () => buffer(bright));
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      ...bright,
      samples: 2,
      resolveDepthBuffer: !phone,
      depthTexture: phone ? null : new THREE.DepthTexture(1, 1),
    });
    if (phone) this.use.shade = this.use.shafts = this.use.motion = false;
    const depth = {
      tDepth: { value: this.target.depthTexture },
      uLens: { value: this.lens },
      uRange: { value: this.range },
    };
    const fresh = () => ({
      tSource: { value: null },
      uTexel: { value: new THREE.Vector2() },
    });

    this.bright = pass(fresh(), `
      uniform sampler2D tSource;
      uniform vec2 uTexel;
      varying vec2 vUv;
      vec4 lit(vec2 at) {
        vec3 c = min(texture2D(tSource, vUv + at * uTexel).rgb, vec3(24.0));
        c *= smoothstep(0.98, 1.15, dot(c, vec3(0.2126, 0.7152, 0.0722)));
        // One tiny bright dot must not make the whole glow flicker.
        float weight = 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.25);
        return vec4(c, 1.0) * weight;
      }
      void main() {
        vec4 sum = lit(vec2(-1.0)) + lit(vec2(1.0)) + lit(vec2(-1.0, 1.0)) + lit(vec2(1.0, -1.0));
        gl_FragColor = vec4(sum.rgb / sum.a, 1.0);
      }
    `);
    this.shrink = pass(fresh(), `
      uniform sampler2D tSource;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tSource, vUv).rgb * 4.0;
        c += texture2D(tSource, vUv - uTexel).rgb;
        c += texture2D(tSource, vUv + uTexel).rgb;
        c += texture2D(tSource, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
        c += texture2D(tSource, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
        gl_FragColor = vec4(c / 8.0, 1.0);
      }
    `);
    this.grow = pass(fresh(), `
      uniform sampler2D tSource;
      uniform vec2 uTexel;
      varying vec2 vUv;
      vec3 at(float x, float y) {
        return texture2D(tSource, vUv + vec2(x, y) * uTexel).rgb;
      }
      void main() {
        vec3 c = at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0);
        c += 2.0 * (at(-0.5, 0.5) + at(0.5, 0.5) + at(0.5, -0.5) + at(-0.5, -0.5));
        gl_FragColor = vec4(c / 12.0, 1.0);
      }
    `, true);

    // Corners and the foot of every tree get less light. Green marks the car,
    // which stays sharp while the world rushes by.
    this.corners = pass(
      {
        ...depth,
        uToCar: { value: this.toCar },
        uTexel: { value: new THREE.Vector2() },
      },
      `
      ${place}
      ${grain}
      uniform mat4 uToCar;
      uniform vec2 uTexel;
      varying vec2 vUv;
      vec3 look(vec2 uv) { return placeOf(uv, texture2D(tDepth, uv).r); }
      void main() {
        float depth = texture2D(tDepth, vUv).r;
        gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);
        if (depth >= 1.0) return;
        vec3 p = placeOf(vUv, depth);
        vec3 near = (uToCar * vec4(p, 1.0)).xyz;
        if (abs(near.x) < 15.0 && abs(near.y) < 8.8 && near.z > -3.5 && near.z < 9.0)
          gl_FragColor.g = 1.0;
        float far = smoothstep(150.0, 260.0, -p.z);
        if (far >= 1.0) return;
        vec3 r = look(vUv + vec2(uTexel.x, 0.0)) - p;
        vec3 l = p - look(vUv - vec2(uTexel.x, 0.0));
        vec3 t = look(vUv + vec2(0.0, uTexel.y)) - p;
        vec3 b = p - look(vUv - vec2(0.0, uTexel.y));
        vec3 normal = normalize(cross(
          abs(r.z) < abs(l.z) ? r : l,
          abs(t.z) < abs(b.z) ? t : b));
        float turn = dither(gl_FragCoord.xy) * 6.2832;
        vec2 reach = min(vec2(0.1), 8.0 / (-p.z * uLens * 2.0));
        float sum = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 2.4 + turn;
          vec2 at = vUv + vec2(cos(a), sin(a)) * reach * (float(i) + 0.6) / 8.0;
          vec3 to = look(at) - p;
          float d = dot(to, to);
          sum += max(0.0, dot(to, normal) - 0.06 + p.z * 0.002) / (d + 0.6)
            * smoothstep(110.0, 20.0, d);
        }
        gl_FragColor.r = mix(clamp(1.0 - sum * 0.55, 0.0, 1.0), 1.0, far);
      }
    `);
    this.smooth = pass(fresh(), `
      uniform sampler2D tSource;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        gl_FragColor = 0.25 * (
          texture2D(tSource, vUv + vec2(-1.0, -1.0) * uTexel) +
          texture2D(tSource, vUv + vec2(1.0, -1.0) * uTexel) +
          texture2D(tSource, vUv + vec2(-1.0, 1.0) * uTexel) +
          texture2D(tSource, vUv + vec2(1.0, 1.0) * uTexel));
      }
    `);
    // Sky that is free between here and the sun lights up the haze.
    this.beams = pass(
      {
        tDepth: depth.tDepth,
        uSun: { value: new THREE.Vector2() },
        uAspect: { value: 1 },
      },
      `
      uniform sampler2D tDepth;
      uniform vec2 uSun;
      uniform float uAspect;
      varying vec2 vUv;
      ${grain}
      void main() {
        vec2 way = (uSun - vUv) / 14.0;
        vec2 at = vUv + way * dither(gl_FragCoord.xy);
        float sum = 0.0;
        for (int i = 0; i < 14; i++) {
          sum += step(1.0, texture2D(tDepth, clamp(at, 0.001, 0.999)).r);
          at += way;
        }
        vec2 off = (uSun - vUv) * vec2(uAspect, 1.0);
        float open = sum / 14.0;
        gl_FragColor = vec4(open * open * exp(-dot(off, off) * 2.6), 0.0, 0.0, 1.0);
      }
    `);
    this.final = pass(
      {
        ...depth,
        tWorld: { value: this.target.texture },
        tGlow: { value: this.glows[0].texture },
        tShade: { value: this.shade[1].texture },
        tShafts: { value: this.shafts[1].texture },
        uBack: { value: this.back },
        uGlow: { value: 0 },
        uShade: { value: 0 },
        uMotion: { value: 0 },
        uRays: { value: new THREE.Color(0) },
        uBlur: { value: 0 },
        uSplit: { value: 0 },
        uTime: { value: 0 },
        uLow: { value: this.film.low },
        uHigh: { value: this.film.high },
        uContrast: { value: 0 },
        toneMappingExposure: { value: 1.2 },
      },
      `
      ${phone ? "" : "#define DEEP"}
      #include <tonemapping_pars_fragment>
      uniform sampler2D tWorld;
      uniform sampler2D tGlow;
      uniform sampler2D tShade;
      uniform sampler2D tShafts;
      uniform mat4 uBack;
      uniform float uGlow;
      uniform float uShade;
      uniform float uMotion;
      uniform vec3 uRays;
      uniform float uBlur;
      uniform float uSplit;
      uniform float uTime;
      uniform vec3 uLow;
      uniform vec3 uHigh;
      uniform float uContrast;
      varying vec2 vUv;
      ${phone ? "" : place}
      ${grain}
      const int SAMPLES = ${phone ? 4 : 6};
      const vec3 EYE = vec3(0.2126, 0.7152, 0.0722);
      void main() {
        vec2 away = vUv - vec2(0.5, 0.56);
        // The car and the road ahead stay sharp; only the edges streak.
        float edge = smoothstep(0.2, 0.72, length(away));
        vec2 way = away * uBlur * edge;
        float still = 0.0;
        #ifdef DEEP
          if (uMotion > 0.0) {
            still = texture2D(tShade, vUv).g;
            float depth = texture2D(tDepth, vUv).r;
            if (depth < 1.0) {
              // Where this spot was one frame ago.
              vec4 old = uBack * vec4(placeOf(vUv, depth), 1.0);
              vec2 step = (vUv - (old.xy / old.w * 0.5 + 0.5)) * uMotion;
              way += step * min(1.0, 0.045 / max(length(step), 0.0001));
            }
            way *= 1.0 - still;
          }
        #endif
        vec3 color = vec3(0.0);
        if (dot(way, way) > 0.0000006) {
          float start = dither(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5;
          float total = 0.0;
          for (int i = 0; i < SAMPLES; i++) {
            vec2 at = vUv + way * ((float(i) + start + 0.5) / float(SAMPLES) - 0.5);
            float weight = 1.0;
            #ifdef DEEP
              // The car must not smear into the road.
              if (uMotion > 0.0) weight = 1.001 - texture2D(tShade, at).g;
            #endif
            color += texture2D(tWorld, at).rgb * weight;
            total += weight;
          }
          color /= total;
        } else color = texture2D(tWorld, vUv).rgb;
        if (uSplit > 0.001) {
          color.r = texture2D(tWorld, vUv - away * uSplit).r;
          color.b = texture2D(tWorld, vUv + away * uSplit).b;
        }
        float light = dot(color, EYE);
        // Lamps are never in the shade.
        if (uShade > 0.0) color *= mix(1.0, texture2D(tShade, vUv).r,
          uShade * (1.0 - smoothstep(0.7, 1.6, light)));
        if (uGlow > 0.0) color += texture2D(tGlow, vUv).rgb * uGlow;
        color += uRays * texture2D(tShafts, vUv).r;
        light = dot(color, EYE);
        color = max(vec3(0.0), mix(vec3(light), color, 1.1));
        float speck = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0,
          vec2(12.9898, 78.233))) * 43758.5453);
        color *= 1.0 + (speck - 0.5) * 0.05;
        color = sRGBTransferOETF(vec4(ACESFilmicToneMapping(color), 1.0)).rgb;
        // The film look: curve first, then tinted shadows and highlights.
        color = mix(color, color * color * (3.0 - 2.0 * color), uContrast);
        light = dot(color, EYE);
        color += uLow * (1.0 - light) * (1.0 - light);
        color *= mix(vec3(1.0), uHigh, light);
        color *= 1.0 - 0.1 * smoothstep(0.35, 0.95, length(vUv - 0.5) * 1.15);
        gl_FragColor = vec4(color, 1.0);
      }
    `);
  }

  setSize(width: number, height: number) {
    const fit = (target: THREE.WebGLRenderTarget, by: number) =>
      target.setSize(
        Math.max(1, Math.round(width / by)),
        Math.max(1, Math.round(height / by)),
      );
    fit(this.target, 1);
    this.view.setSize(width, height);
    this.glows.forEach((glow, i) => fit(glow, 4 << i));
    for (const shade of this.shade) fit(shade, this.phone ? 64 : 2);
    for (const shaft of this.shafts) fit(shaft, this.phone ? 64 : 4);
  }

  private draw(
    material: THREE.ShaderMaterial,
    target: THREE.WebGLRenderTarget | null,
    source?: THREE.WebGLRenderTarget,
  ) {
    const { uniforms } = material;
    if (source) {
      uniforms.tSource.value = source.texture;
      uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
    }
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  render(frame: number) {
    const { renderer, camera, use } = this;
    const { autoClear } = renderer;
    camera.updateMatrixWorld();
    this.planet.updateMatrixWorld();
    this.car.updateMatrixWorld();
    this.view.render(renderer, this.target, this.target, frame, false);
    renderer.autoClear = false;
    this.time += frame;
    this.follow(frame);
    if (use.glow) this.light();
    if (use.shade || use.motion) {
      this.corners.uniforms.uTexel.value.set(
        2 / this.target.width,
        2 / this.target.height,
      );
      this.draw(this.corners, this.shade[0]);
      this.draw(this.smooth, this.shade[1], this.shade[0]);
    }
    const rays = use.shafts ? this.cast() : 0;
    const { uniforms: u } = this.final;
    u.uGlow.value = use.glow ? this.glow : 0;
    u.uShade.value = use.shade ? 0.85 : 0;
    u.uMotion.value =
      use.motion && this.started ? Math.min(1, SHUTTER / Math.max(frame, 0.004)) : 0;
    u.uRays.value.copy(this.rays).multiplyScalar(rays);
    u.uBlur.value = this.blur;
    u.uSplit.value = this.split;
    u.uTime.value = this.time;
    u.uContrast.value = this.film.contrast;
    this.draw(this.final, null);
    this.started = true;
    renderer.autoClear = autoClear;
  }

  /** Works out how the world moved since the last picture. */
  private follow(frame: number) {
    const { camera, planet } = this;
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    this.lens.set(tall * camera.aspect, tall);
    this.range.set(camera.near, camera.far);
    this.toCar
      .copy(this.car.matrixWorld)
      .invert()
      .multiply(camera.matrixWorld);
    // From what the camera sees now, to the planet, to the last picture.
    this.back
      .copy(planet.matrixWorld)
      .invert()
      .multiply(camera.matrixWorld)
      .premultiply(this.before);
    if (frame <= 0) return;
    this.before
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(this.scratch.copy(planet.matrixWorld));
  }

  private light() {
    const { glows } = this;
    this.draw(this.bright, glows[0], this.target);
    for (let i = 1; i < GLOWS; i++) this.draw(this.shrink, glows[i], glows[i - 1]);
    for (let i = GLOWS - 1; i > 0; i--) this.draw(this.grow, glows[i - 1], glows[i]);
  }

  /** Draws the shafts, and tells how strong they are from here. */
  private cast() {
    if (this.rays.r + this.rays.g + this.rays.b < 0.004) return 0;
    const { camera } = this;
    const facing = camera.getWorldDirection(this.ahead).dot(this.sun);
    if (facing < 0.2) return 0;
    this.point.copy(camera.position).addScaledVector(this.sun, 1000).project(camera);
    const x = this.point.x * 0.5 + 0.5;
    const y = this.point.y * 0.5 + 0.5;
    const out = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) - 0.5;
    const seen = 1 - THREE.MathUtils.smoothstep(out, 0, 0.35);
    if (!seen) return 0;
    this.beams.uniforms.uSun.value.set(x, y);
    this.beams.uniforms.uAspect.value = camera.aspect;
    this.draw(this.beams, this.shafts[0]);
    this.draw(this.smooth, this.shafts[1], this.shafts[0]);
    return seen * 0.75;
  }

  dispose() {
    for (const target of [this.target, ...this.shafts, ...this.glows, ...this.shade])
      target.dispose();
    this.target.depthTexture?.dispose();
    for (const material of [
      this.bright, this.shrink, this.grow, this.corners, this.smooth, this.beams, this.final,
    ])
      material.dispose();
    this.quad.dispose();
  }
}

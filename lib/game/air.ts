import * as THREE from "three";

/** Room around the car in which things float. They wrap at its walls. */
const ROOM = new THREE.Vector3(190, 190, 64);

/** What floats in the air of a place. */
export interface Drift {
  color: number;
  /** 0 to 1, how many of them. */
  amount: number;
  size: number;
  /** Units per second, along x, y and up. */
  flow: [number, number, number];
  /** How far they swing. */
  swing: number;
  /** 1 tumbles like a leaf, 0 stays round. */
  flat: number;
  /** Above 1 they shine, and blink like fireflies. */
  glow: number;
}

/** Snow, petals, embers and the like, moved by the graphics card. */
export class AirParticles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly offset = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly before = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private started = false;

  constructor(
    private readonly count: number,
    /** Reduced motion: nothing floats. */
    private readonly reduce: boolean,
  ) {
    const geometry = new THREE.BufferGeometry();
    const seeds = Float32Array.from({ length: count * 3 }, Math.random);
    const kinds = Float32Array.from({ length: count }, Math.random);
    geometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
    geometry.setAttribute("aKind", new THREE.BufferAttribute(kinds, 1));
    this.points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uOffset: { value: this.offset },
          uRoom: { value: ROOM },
          uColor: { value: new THREE.Color() },
          uSize: { value: 1 },
          uFlow: { value: new THREE.Vector3() },
          uSwing: { value: 0 },
          uFlat: { value: 0 },
          uGlow: { value: 1 },
          uScale: { value: 400 },
        },
        vertexShader: `
          attribute float aKind;
          uniform float uTime, uSize, uSwing, uGlow, uScale;
          uniform vec3 uOffset, uRoom, uFlow;
          varying float vAlpha;
          varying float vTurn;
          varying float vLight;
          void main() {
            float t = uTime * (0.7 + aKind * 0.6);
            vec3 p = position * uRoom + uOffset + uFlow * t;
            p.xy += uSwing * vec2(sin(t * 1.3 + aKind * 40.0), cos(t + aKind * 70.0));
            p = mod(p, uRoom) - uRoom * 0.5;
            // Nothing pops in or out at the walls.
            vec3 wall = smoothstep(0.5, 0.38, abs(p / uRoom));
            vAlpha = wall.x * wall.y * wall.z;
            p.z += uRoom.z * 0.42;
            vec4 seen = modelViewMatrix * vec4(p, 1.0);
            // Too close to the lens they would only be in the way.
            vAlpha *= smoothstep(14.0, 40.0, -seen.z);
            vTurn = t * (2.0 + aKind * 3.0) + aKind * 50.0;
            vLight = uGlow > 1.0
              ? mix(0.1, uGlow, pow(0.5 + 0.5 * sin(t * 1.7 + aKind * 90.0), 3.0)) : uGlow;
            gl_PointSize = clamp(uSize * (0.6 + aKind * 0.8) * uScale / max(1.0, -seen.z), 1.0, 15.0);
            gl_Position = projectionMatrix * seen;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uFlat;
          varying float vAlpha;
          varying float vTurn;
          varying float vLight;
          void main() {
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float c = cos(vTurn), s = sin(vTurn);
            p = mat2(c, -s, s, c) * p;
            // A flat thing that tumbles looks thin, then wide.
            p.y /= mix(1.0, 0.25 + 0.55 * abs(sin(vTurn * 1.7)), uFlat);
            float d = dot(p, p);
            if (d > 1.0) discard;
            float soft = mix(1.0 - d, smoothstep(1.0, 0.7, d), uFlat);
            float light = mix(1.0, 0.75 + 0.35 * abs(cos(vTurn * 1.7)), uFlat);
            gl_FragColor = vec4(uColor * light * max(vLight, 0.35), soft * vAlpha * min(1.0, vLight) * 0.85);
          }
        `,
      }),
    );
    this.points.frustumCulled = false;
  }

  fill(drift?: Drift) {
    const { uniforms } = this.points.material;
    this.points.visible = !!drift && !this.reduce;
    if (!drift) return;
    this.points.geometry.setDrawRange(0, Math.round(this.count * drift.amount));
    uniforms.uColor.value.set(drift.color);
    uniforms.uSize.value = drift.size;
    uniforms.uFlow.value.set(...drift.flow);
    uniforms.uSwing.value = drift.swing;
    uniforms.uFlat.value = drift.flat;
    uniforms.uGlow.value = drift.glow;
  }

  /** The car stands still and the world turns, so the air moves with it. */
  update(frame: number, planet: THREE.Object3D, car: THREE.Vector3, tall: number) {
    const { uniforms } = this.points.material;
    this.points.position.copy(car);
    uniforms.uTime.value += Math.min(frame, 0.1);
    uniforms.uScale.value = tall * 0.8;
    if (this.started) {
      this.turn.copy(planet.quaternion).multiply(this.before.invert());
      this.spot.copy(car).applyQuaternion(this.turn).sub(car);
      this.offset.x += this.spot.x;
      this.offset.y += this.spot.y;
      // Keeps the numbers small, or the motion would get rough after a while.
      this.offset.set(this.offset.x % ROOM.x, this.offset.y % ROOM.y, 0);
    }
    this.before.copy(planet.quaternion);
    this.started = true;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

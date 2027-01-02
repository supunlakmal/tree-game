import * as THREE from "three";
import type { Power } from "./arcade";
import { PLANET_RADIUS as R } from "./config";
import { at, colored, ink, merge } from "./shape";

/** The colour that stands for a power everywhere: beam, effects and badges. */
export const tints: Record<Power, number> = {
  Nitro: 0x28b8ff,
  Magnet: 0xf86aff,
  Shield: 0x50ffaa,
  Blast: 0xff6426,
  Ramp: 0xffb827,
};

const up = new THREE.Vector3(0, 0, 1);

/** Parts of one object, by how they take the light. */
interface Shape {
  paint?: THREE.BufferGeometry[];
  metal?: THREE.BufferGeometry[];
  glow?: THREE.BufferGeometry[];
}

/** A round part turned around the vertical axis. */
const lathe = (points: [number, number][], segments = 24) =>
  new THREE.LatheGeometry(
    points.map(([r, h]) => new THREE.Vector2(r, h)),
    segments,
  ).rotateX(Math.PI / 2);

const hoop = (radius: number, tube: number, z: number) =>
  new THREE.TorusGeometry(radius, tube, 6, 24).translate(0, 0, z);

const post = (radius: number, height: number, x: number, z: number) =>
  new THREE.CylinderGeometry(radius, radius, height, 16)
    .rotateX(Math.PI / 2)
    .translate(x, 0, z);

function bottle(): Shape {
  const steel = ink(0xd5dde6);
  const turn = (part: THREE.BufferGeometry) =>
    part.translate(0, 0, -1).rotateY(0.38);
  const body = lathe([
    [0, -6.2], [2.2, -6.1], [3, -5.5], [3.2, -4.6], [3.2, 2.6], [3, 3.9],
    [2.3, 5], [1.3, 5.6], [1, 5.8],
  ]);
  const gauge = (r: number, depth: number, y: number) =>
    new THREE.CylinderGeometry(r, r, depth, 18).translate(0, y, 7.2);
  return {
    paint: [turn(colored(body, ink(0x0a4fd8)))],
    metal: [
      hoop(3.25, 0.28, -3.6),
      hoop(3.25, 0.28, 1.9),
      lathe([[1.15, 5.6], [1.15, 6.4], [0.7, 6.5], [0.7, 8.2], [0, 8.3]], 14),
      hoop(1.5, 0.26, 8.6),
      new THREE.BoxGeometry(3, 0.3, 0.3).translate(0, 0, 8.6),
      gauge(1.35, 1, 1.3),
      new THREE.CylinderGeometry(0.5, 0.5, 2.6, 10)
        .rotateZ(Math.PI / 2)
        .translate(-1.6, 0, 7),
    ].map((part) => turn(colored(part, steel))),
    glow: [
      turn(colored(hoop(3.24, 0.22, -0.9), ink(0x28c8ff, 3.2))),
      turn(colored(gauge(1, 1.1, 1.32), ink(0x9ff0ff, 1.5))),
    ],
  };
}

function horseshoe(): Shape {
  const arc = (phase: number, z: number) => {
    const points = Array.from({ length: 8 }, (_, i) =>
      at(
        -3.9 + (7.8 * i) / 7,
        i % 7 ? 0.7 * Math.sin(i * 2.4 + phase) : 0,
        z + (i % 7 ? 0.9 * Math.cos(i * 3.1 + phase) : 0),
      ),
    );
    return new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.1),
      21,
      0.11,
      4,
    );
  };
  const bend = new THREE.TorusGeometry(4.2, 1.65, 12, 24, Math.PI)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, -1.4);
  return {
    paint: [bend, post(1.65, 4, -4.2, 0.6), post(1.65, 4, 4.2, 0.6)].map(
      (part) => colored(part, ink(0xe0101c)),
    ),
    metal: [-4.2, 4.2].flatMap((x) => [
      colored(post(1.72, 2.6, x, 3.8), ink(0xe6ebf2)),
      colored(post(1.85, 0.35, x, 2.5), ink(0x9aa3ae)),
    ]),
    glow: [arc(0, 4.6), arc(2, 3.6)].map((part) =>
      colored(part, ink(0xff9dff, 3.4)),
    ),
  };
}

/** A flat outline with bevelled edges, standing upright and facing sideways. */
function plate(points: [number, number][], depth: number, bevel: number) {
  const outline = new THREE.Shape(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
  );
  return new THREE.ExtrudeGeometry(outline, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  })
    .translate(0, 0, -depth / 2)
    .rotateX(Math.PI / 2);
}

const crest = (size: number) =>
  (
    [
      [0, 4.1], [1.6, 3.4], [3.2, 3.1], [3.1, 0.4], [2.3, -1.9], [0, -4.2],
      [-2.3, -1.9], [-3.1, 0.4], [-3.2, 3.1], [-1.6, 3.4],
    ] as [number, number][]
  ).map(([x, y]) => [x * size, y * size] as [number, number]);

function guard(): Shape {
  return {
    metal: [colored(plate(crest(1), 0.9, 0.3), ink(0xcfe2da))],
    paint: [colored(plate(crest(0.78), 1.7, 0.1), ink(0x0b6a44))],
    glow: [
      colored(
        plate([[-0.45, 1.9], [0.45, 1.9], [0.45, -2], [-0.45, -2]], 2.1, 0),
        ink(0x7dffc4, 2.2),
      ),
      colored(
        plate([[-1.5, 0.85], [1.5, 0.85], [1.5, -0.05], [-1.5, -0.05]], 2.1, 0),
        ink(0x7dffc4, 2.2),
      ),
    ],
  };
}

/** Dark plates around a hot middle, which shows through the gaps. */
function core(): Shape {
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const { position } = ball.attributes;
  const points: number[] = [];
  const corner = () => new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    const face = [0, 1, 2].map((j) =>
      corner().fromBufferAttribute(position, i + j),
    );
    const middle = corner().add(face[0]).add(face[1]).add(face[2]).divideScalar(3);
    const lift = 5.3 + 0.5 * Math.sin(i * 2.7);
    const top = face.map((p) => p.clone().lerp(middle, 0.17).multiplyScalar(lift));
    const low = face.map((p) => p.clone().lerp(middle, 0.1).multiplyScalar(4.3));
    for (const p of top) points.push(...p);
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3;
      for (const p of [low[j], low[k], top[j], top[j], low[k], top[k]])
        points.push(...p);
    }
  }
  ball.dispose();
  const plates = new THREE.BufferGeometry();
  plates.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  plates.computeVertexNormals();
  return {
    metal: [colored(plates, ink(0x4a4448))],
    glow: [
      colored(new THREE.IcosahedronGeometry(4.5, 2), (p) =>
        ink(0xff5a14, 2 + 1.1 * Math.sin(p.x * 1.7 + p.y * 2.3 + p.z * 1.3)),
      ),
    ],
  };
}

function launch(): Shape {
  const chevron = (z: number, w: number, t: number) =>
    (
      [
        [0, 2.9], [w, -0.9], [w, -0.9 - t], [0, 2.9 - t], [-w, -0.9 - t],
        [-w, -0.9],
      ] as [number, number][]
    ).map(([x, y]) => [x, y + z] as [number, number]);
  const steps = [-4.6, -0.4, 3.8];
  return {
    metal: steps.map((z, i) =>
      colored(plate(chevron(z, 5.2 - i * 0.5, 2), 1.6, 0.3), ink(0x6a6258)),
    ),
    glow: steps.map((z, i) =>
      colored(
        plate(chevron(z - 0.45, 4.7 - i * 0.5, 1.1), 2.5, 0),
        ink(0xffa51c, 1.3 + i * 0.7),
      ),
    ),
  };
}

const shapes: Record<Power, () => Shape> = {
  Nitro: bottle,
  Magnet: horseshoe,
  Shield: guard,
  Blast: core,
  Ramp: launch,
};

/** Merged parts of one object, about 14 units tall around its middle. */
export function createShape(kind: Power) {
  return Object.entries(shapes[kind]()).map(
    ([finish, parts]) =>
      [finish as keyof Shape, merge(parts as THREE.BufferGeometry[])] as const,
  );
}

const plain = `
  varying vec3 vNormal;
  varying vec3 vEye;
  varying vec3 vPoint;
  void main() {
    vPoint = position;
    vNormal = normalMatrix * normal;
    vec4 seen = modelViewMatrix * vec4(position, 1.0);
    vEye = -seen.xyz;
    gl_Position = projectionMatrix * seen;
  }
`;

interface Uniforms {
  [name: string]: number | THREE.Color | THREE.Vector3;
}

/** Light without a body: nothing behind it gets darker. */
function beamOf(
  uniforms: Uniforms,
  fragment: string,
  vertexShader = plain,
  side: THREE.Side = THREE.DoubleSide,
) {
  return new THREE.ShaderMaterial({
    uniforms: Object.fromEntries(
      Object.entries(uniforms).map(([name, value]) => [name, { value }]),
    ),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side,
    vertexShader,
    fragmentShader:
      Object.entries(uniforms)
        .map(
          ([name, value]) =>
            `uniform ${typeof value === "number" ? "float" : "vec3"} ${name};\n`,
        )
        .join("") +
      "varying vec3 vNormal;\nvarying vec3 vEye;\nvarying vec3 vPoint;\n" +
      fragment,
  });
}

/** A thin skin of glass: clear in the middle and bright at the edge. */
const glass = (color: THREE.Color) =>
  beamOf(
    { uColor: color, uTime: 0, uPower: 1, uHit: 0 },
    `void main() {
      float facing = abs(dot(normalize(vNormal), normalize(vEye)));
      float edge = pow(max(0.0, 1.0 - facing), 3.4);
      float sheen = 0.5 + 0.5 * sin(vPoint.z * 7.0 + vPoint.x * 3.0 - uTime * 3.0);
      float ring = uHit * (0.5 + 0.5 * sin(facing * 26.0 - uTime * 22.0));
      float light = edge * 1.35 + 0.012 + sheen * edge * 0.5 + ring * 0.5;
      gl_FragColor = vec4(uColor * light * uPower, 1.0);
    }`,
    plain,
    THREE.FrontSide,
  );

interface Token {
  kind: Power;
  mesh: THREE.Object3D;
}

class PowerUp extends THREE.Group {
  private readonly model = new THREE.Group();
  private readonly pieces: Partial<Record<keyof Shape, THREE.Mesh>> = {};
  private readonly lights: THREE.ShaderMaterial[] = [];
  private readonly base = new THREE.Vector3();
  /** 0 is hidden and 1 is in full view. */
  private shown = 0;
  private caught = false;

  constructor(
    readonly token: Token,
    private readonly index: number,
    finishes: Record<keyof Shape, THREE.Material>,
  ) {
    super();
    const { kind } = token;
    for (const [finish, shape] of createShape(kind)) {
      const part = new THREE.Mesh(shape, finishes[finish]);
      this.pieces[finish] = part;
      this.model.add(part);
    }
    const color = new THREE.Color(tints[kind]);
    if (kind === "Shield") {
      const bubble = glass(color);
      this.lights.push(bubble);
      this.model.add(
        new THREE.Mesh(new THREE.SphereGeometry(6.8, 32, 20), bubble),
      );
    }
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(5.4, 6.6, 34, 28, 1, true)
        .rotateX(Math.PI / 2)
        .translate(0, 0, 17),
      beamOf(
        { uColor: color, uTime: 0, uPower: 1 },
        `void main() {
          float facing = abs(dot(normalize(vNormal), normalize(vEye)));
          float high = vPoint.z / 34.0;
          float rise = 0.75 + 0.25 * sin(vPoint.z * 0.7 - uTime * 4.0);
          float light = pow(max(0.0, 1.0 - high), 2.2) 
            * facing * facing * 0.34 * rise;
          gl_FragColor = vec4(uColor * light * uPower, 1.0);
        }`,
      ),
    );
    const ring = new THREE.Mesh(
      new THREE.CircleGeometry(11, 40).translate(0, 0, 0.5),
      beamOf(
        { uColor: color, uTime: 0, uPower: 1 },
        `void main() {
          float r = length(vPoint.xy) / 11.0;
          float a = atan(vPoint.y, vPoint.x);
          float dash = smoothstep(-0.25, 0.1, sin(a * 6.0 + uTime * 1.6));
          float line = exp(-abs(r - 0.66) * 46.0) * 1.5
            + exp(-abs(r - 0.84) * 60.0) * dash * 1.1;
          float pool = pow(max(0.0, 1.0 - r), 1.6) * 0.4;
          gl_FragColor = vec4(uColor * (line + pool) * uPower, 1.0);
        }`,
      ),
    );
    this.lights.push(beam.material, ring.material);
    this.add(ring, beam, this.model);
  }

  update(frame: number, time: number, driver: THREE.Vector3) {
    const { mesh } = this.token;
    if (mesh.visible) {
      // Put down somewhere new: grow again.
      if (this.caught || this.base.distanceToSquared(mesh.position) > 900)
        this.shown = 0;
      this.caught = false;
      this.base.copy(mesh.position);
      this.shown = Math.min(1, this.shown + frame / 0.55);
    } else {
      if (this.shown && !this.caught) this.caught = true;
      this.shown = Math.max(0, this.shown - frame / 0.2);
    }
    this.visible = this.shown > 0;
    if (!this.visible) return;
    this.position.copy(this.base).setLength(R);
    const gap = this.position.distanceTo(driver);
    // Pulled into the car when it is taken rather than moved elsewhere.
    if (this.caught && gap < 70)
      this.position.lerp(driver, 1 - this.shown).setLength(R);
    this.quaternion.setFromUnitVectors(up, this.base.clone().normalize());
    const t = this.shown - 1;
    const size = this.caught ? this.shown : 1 + 2.4 * t ** 3 + 1.4 * t ** 2;
    this.model.scale.setScalar(Math.max(0.001, size * 1.25));
    this.model.position.z = 12.5 + 1.3 * Math.sin(time * 2.2 + this.index * 1.7);
    this.model.rotation.z = time * 1.25 + this.index;
    if (this.token.kind === "Blast") this.model.rotation.x = time * 0.7;
    const { glow } = this.pieces;
    if (glow && this.token.kind === "Magnet")
      glow.scale.z = time ? 1 + 0.12 * Math.sin(time * 31) : 1;
    const power =
      this.shown * (1 - THREE.MathUtils.smoothstep(gap, 260, 430));
    for (const { uniforms } of this.lights) {
      uniforms.uTime.value = time;
      uniforms.uPower.value = power;
    }
  }
}

/** Draws the power-ups on the road. Where they are is up to the simulation. */
export class PowerUps extends THREE.Group {
  private time = 0;
  private readonly items: PowerUp[];

  constructor(
    tokens: Token[],
    private readonly reduce: boolean,
  ) {
    super();
    const finishes = {
      paint: new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.45,
        roughness: 0.24,
        envMapIntensity: 1.7,
      }),
      metal: new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.92,
        roughness: 0.26,
        envMapIntensity: 1.7,
      }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    };
    this.items = tokens.map((token, i) => new PowerUp(token, i, finishes));
    this.add(...this.items);
  }

  update(frame: number, driver: THREE.Vector3) {
    if (!this.reduce) this.time += frame;
    for (const item of this.items) item.update(frame, this.time, driver);
  }
}

// Lies on the ground and follows the curve of the planet.
const ground = `
  varying vec3 vNormal;
  varying vec3 vEye;
  varying vec3 vPoint;
  uniform float uSize;
  void main() {
    vPoint = position;
    vNormal = normal;
    vec3 spot = vec3(position.xy * uSize, 0.0);
    spot.z -= dot(spot.xy, spot.xy) / ${(2 * R).toFixed(1)};
    vec4 seen = modelViewMatrix * vec4(spot, 1.0);
    vEye = -seen.xyz;
    gl_Position = projectionMatrix * seen;
  }
`;

interface Wave {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  age: number;
  seconds: number;
  /** Stays with the car instead of lying on the ground. */
  carried: boolean;
}

interface Driving {
  boost: boolean;
  thrust: boolean;
  speed: number;
  maxSpeed: number;
  jumpHeight: number;
}
interface Running {
  elapsed: number;
  shield: number;
  magnet: number;
  blast: number;
}

/** What an active power looks like around the car. Sits inside the car. */
export class PowerEffects extends THREE.Group {
  private time = 0;
  private thrust = 0;
  private bubble = 0;
  private hit = 0;
  private pull = 0;
  private jump = 0;
  private blast = 0;
  private readonly flames = new THREE.Group();
  private readonly fire: THREE.ShaderMaterial[];
  private readonly glow: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly shield: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly waves: Wave[];

  constructor(
    phone: boolean,
    private readonly reduce: boolean,
  ) {
    super();
    const disc = new THREE.RingGeometry(0, 1, phone ? 40 : 64, 10);

    // Each flame is a soft outer plume around a hot core.
    const plume = new THREE.CylinderGeometry(0.9, 0.5, 1, 18, 14, true)
      .rotateZ(-Math.PI / 2)
      .translate(-0.5, 0, 0);
    this.fire = [0, 1].map((hot) =>
      beamOf(
        { uTime: 0, uPower: 0, uHot: hot, uShift: hot * 3 },
        `void main() {
          float along = -vPoint.x;
          float facing = abs(dot(normalize(vNormal), normalize(vEye)));
          float flow = sin(along * 17.0 - uTime * 46.0 + uShift)
            * sin(along * 9.0 - uTime * 31.0);
          // Bright knots, as in the exhaust of a jet.
          float knots = 0.72 + 0.28 * cos(along * 26.0);
          float light = pow(max(0.0, 1.0 - along), mix(1.5, 1.1, uHot))
            * pow(max(0.0, facing), 1.4) * (0.85 + 0.25 * flow) * knots;
          vec3 outer = mix(vec3(0.12, 0.75, 2.6), vec3(0.5, 0.12, 1.7), along);
          vec3 inner = mix(vec3(2.4, 3.0, 3.4), vec3(0.2, 1.3, 3.0), along);
          gl_FragColor = vec4(mix(outer, inner, uHot) * light * uPower, 1.0);
        }`,
      ),
    );
    for (const y of [-3.7, 3.7])
      this.fire.forEach((material) => {
        const flame = new THREE.Mesh(plume, material);
        flame.position.set(-12.3, y, -1.8);
        this.flames.add(flame);
      });

    this.glow = new THREE.Mesh(
      disc,
      beamOf(
        { uSize: 15, uPower: 0 },
        `void main() {
          float r = length(vPoint.xy);
          gl_FragColor = vec4(
            vec3(0.05, 0.38, 1.0) * pow(max(0.0, 1.0 - r), 2.2) * 0.75 * uPower, 1.0);
        }`,
        ground,
      ),
    );
    this.glow.scale.set(1.5, 0.75, 1);

    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(1, phone ? 28 : 44, phone ? 18 : 28),
      glass(new THREE.Color(tints.Shield)),
    );
    this.shield.scale.set(17, 10.5, 8.6);
    this.shield.position.z = 0.6;

    this.rings = new THREE.Mesh(
      disc,
      beamOf(
        {
          uSize: 38,
          uTime: 0,
          uPower: 0,
          uColor: new THREE.Color(tints.Magnet),
        },
        `void main() {
          float r = length(vPoint.xy);
          // Two rings run inwards and brighten on the way.
          float at = fract(r * 1.0 + uTime * 0.75);
          float next = fract(at + 0.5);
          float line = exp(-abs(at - 0.5) * 34.0) + exp(-abs(next - 0.5) * 34.0);
          float fade = (1.0 - smoothstep(0.75, 1.0, r)) * smoothstep(0.22, 0.45, r);
          gl_FragColor = vec4(uColor * line * fade * 0.55 * uPower, 1.0);
        }`,
        ground,
      ),
    );

    this.waves = Array.from({ length: 4 }, () => ({
      mesh: new THREE.Mesh(
        disc,
        beamOf(
          { uSize: 1, uAge: 0, uColor: new THREE.Color() },
          `void main() {
            float r = length(vPoint.xy);
            float front = 1.0 - pow(max(0.0, 1.0 - uAge), 2.2);
            float behind = front - r;
            float line = behind > 0.0
              ? exp(-behind * 13.0) : exp(behind * 75.0);
            float rim = exp(-abs(behind) * 55.0);
            gl_FragColor = vec4(
              (uColor * line * 0.9 + mix(uColor, vec3(1.0), 0.6) * rim * 1.5)
                * (1.0 - uAge) * (1.0 - smoothstep(0.94, 1.0, r)), 1.0);
          }`,
          ground,
        ),
      ),
      age: 1,
      seconds: 1,
      carried: false,
    }));
    this.add(
      this.flames,
      this.glow,
      this.shield,
      this.rings,
      ...this.waves.map((wave) => wave.mesh),
    );
    this.traverse((part) => (part.frustumCulled = false));
  }

  private wave(
    color: THREE.ColorRepresentation,
    size: number,
    seconds: number,
    carried = false,
  ) {
    const wave = this.waves.reduce((a, b) =>
      b.age / b.seconds > a.age / a.seconds ? b : a,
    );
    Object.assign(wave, { age: 0, seconds, carried });
    const { uniforms } = wave.mesh.material;
    uniforms.uColor.value.set(color);
    uniforms.uSize.value = size;
  }

  /** A short ring of light in the colour of the power. */
  collect(kind: Power) {
    if (kind !== "Blast") this.wave(tints[kind], 20, 0.45, true);
  }

  /** Something ran into the car. */
  strike() {
    this.hit = 1;
  }

  update(frame: number, car: Driving, round: Running, dust: THREE.Color) {
    if (!this.reduce) this.time += frame;
    const ease = 1 - Math.exp(-11 * frame);
    const floor = -3.6 - car.jumpHeight;

    const burning = car.boost && car.thrust;
    this.thrust += ((burning ? 1 : 0) - this.thrust) * ease;
    this.flames.visible = this.glow.visible = this.thrust > 0.02;
    const pace = Math.min(1.45, Math.abs(car.speed) / car.maxSpeed);
    const flicker = this.reduce ? 1 : 1 + 0.09 * Math.sin(this.time * 71);
    this.flames.children.forEach((flame, i) => {
      const hot = i % 2;
      flame.scale.set(
        (hot ? 5 : 11) * (0.5 + 0.55 * pace) * this.thrust * flicker,
        hot ? 0.75 : 1.5,
        hot ? 0.75 : 1.5,
      );
    });
    for (const { uniforms } of this.fire) {
      uniforms.uTime.value = this.time;
      uniforms.uPower.value = this.thrust;
    }
    this.glow.position.set(-20, 0, floor);
    this.glow.material.uniforms.uPower.value =
      this.thrust * flicker * Math.max(0, 1 - car.jumpHeight / 12);

    const left = round.shield - round.elapsed;
    // A warning that it is about to end.
    const blink =
      left < 1.5 && !this.reduce ? 0.55 + 0.45 * Math.cos(left * 20) : 1;
    this.bubble += ((left > 0 ? blink : 0) - this.bubble) * ease * 1.4;
    this.hit *= Math.exp(-5 * frame);
    this.shield.visible = this.bubble > 0.02;
    const shell = this.shield.material.uniforms;
    shell.uTime.value = this.time;
    shell.uPower.value = this.bubble * 0.85 + this.hit;
    shell.uHit.value = this.reduce ? 0 : this.hit;

    this.pull += ((round.magnet > round.elapsed ? 1 : 0) - this.pull) * ease;
    this.rings.visible = this.pull > 0.02;
    this.rings.position.z = floor;
    this.rings.material.uniforms.uTime.value = this.time;
    this.rings.material.uniforms.uPower.value = this.pull;

    if (round.blast > this.blast) this.wave(tints.Blast, 115, 0.6);
    this.blast = round.blast;
    if (car.jumpHeight > 0.5 && this.jump <= 0.5) this.wave(0xcfe6ff, 24, 0.35);
    if (car.jumpHeight <= 0.5 && this.jump > 0.5) this.wave(dust, 32, 0.5);
    this.jump = car.jumpHeight;
    for (const wave of this.waves) {
      wave.age += frame;
      wave.mesh.visible = wave.age < wave.seconds;
      wave.mesh.position.z = wave.carried ? -3.6 : floor;
      wave.mesh.material.uniforms.uAge.value = Math.min(
        1,
        wave.age / wave.seconds,
      );
    }
  }
}

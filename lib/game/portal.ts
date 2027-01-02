import * as THREE from "three";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { PLANET_RADIUS } from "./config";

/** How far ahead a portal opens. */
export const PORTAL_AHEAD = 330;
/** It closes in at least this fast, so a parked car still gets through. */
const MIN_SPEED = 90;
/** And no faster than this, so there is time to look through it. */
const MAX_SPEED = 165;
const RADIUS = 46;
const HEIGHT = 27;
/** The ring and its glow reach past the opening. */
const REACH = 1.5;

/**
 * Keeps the portal in the car's path. It stands still while the car drives
 * straight at it, and slides along when the car turns. Looks only: it reads
 * the car and never changes the run.
 */
export class PortalPath {
  /** Left to go for the car. Negative once it is through. */
  distance = PORTAL_AHEAD;
  constructor(public heading: number) {}
  advance(frame: number, speed: number, angle: number) {
    this.distance -= THREE.MathUtils.clamp(speed, MIN_SPEED, MAX_SPEED) * frame;
    // Lazy while far away, but firmly in line by the time the car arrives.
    const near = Math.max(0, 1 - Math.max(0, this.distance) / PORTAL_AHEAD);
    const turn = 4 + 16 * near;
    this.heading += (angle - this.heading) * (1 - Math.exp(-turn * frame));
  }
}

const vertexShader = `
  varying vec2 vPoint;
  void main() {
    vPoint = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export class Portal {
  private path?: PortalPath;
  private age = 0;
  /** How far in front of the camera the opening is. */
  depth = 0;
  readonly mask = new THREE.Scene();
  readonly rim = new THREE.Scene();
  private readonly position = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly holes: THREE.Mesh[];
  private readonly ring: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor() {
    const circle = new THREE.CircleGeometry(1, 64);
    // Marks the opening wherever nothing stands in front of it.
    const mark = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      fog: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilZPass: THREE.ReplaceStencilOp,
    });
    // Then pushes the depth there to the far end, leaving room for a world.
    const empty = new THREE.ShaderMaterial({
      colorWrite: false,
      depthFunc: THREE.AlwaysDepth,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.EqualStencilFunc,
      vertexShader: `
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w * 0.999999;
        }
      `,
      fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
    });
    this.holes = [mark, empty].map((material, i) => {
      const hole = new THREE.Mesh(circle, material);
      hole.renderOrder = i;
      hole.frustumCulled = false;
      this.mask.add(hole);
      return hole;
    });
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(REACH * 2, REACH * 2),
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color() },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vPoint;
          void main() {
            float r = length(vPoint);
            float a = atan(vPoint.y, vPoint.x);
            float wave = sin(a * 7.0 - uTime * 6.0) * 0.5
              + sin(a * 13.0 + uTime * 9.0) * 0.3
              + sin(a * 29.0 - uTime * 15.0) * 0.2;
            float off = r - 1.0 - wave * 0.012;
            float edge = exp(-abs(off) * 34.0);
            // Flames lick outwards, and a thin film shimmers inside the edge.
            float flame = off > 0.0 ? exp(-off * (9.0 - wave * 4.0)) * 0.34 : 0.0;
            float film = off < 0.0
              ? exp(off * 9.0) * (0.22 + 0.16 * sin(r * 40.0 - uTime * 10.0 + a * 3.0))
              : 0.0;
            float bead = pow(max(0.0, sin(a * 5.0 - uTime * 7.0)), 30.0)
              * exp(-abs(off) * 18.0);
            vec3 light = mix(uColor, vec3(1.0), 0.3) * (edge * 2.6 + bead * 2.5)
              + uColor * (flame + film) * 1.9;
            float fade = smoothstep(${REACH.toFixed(1)}, 1.2, r);
            gl_FragColor = vec4(light * fade, 1.0);
          }
        `,
      }),
    );
    this.ring.frustumCulled = false;
    this.rim.add(this.ring);
  }

  get open() {
    return !!this.path;
  }

  start(angle: number, color: number) {
    this.path = new PortalPath(angle);
    this.age = 0;
    this.ring.material.uniforms.uColor.value.set(color);
  }

  /** True in the frame the camera goes through. */
  update(
    frame: number,
    car: { speed: number; angle: number; jumpHeight: number },
    camera: THREE.Camera,
  ) {
    const { path } = this;
    if (!path) return false;
    this.age += frame;
    this.ring.material.uniforms.uTime.value += frame;
    path.advance(frame, car.speed * 60, car.angle);
    const turn = path.distance / PLANET_RADIUS;
    // Rises to meet a jumping car.
    const lift =
      car.jumpHeight * (1 - THREE.MathUtils.smoothstep(path.distance, 40, 240));
    const r = PLANET_RADIUS + HEIGHT + lift;
    this.position.set(
      Math.cos(path.heading) * Math.sin(turn) * r,
      -Math.sin(path.heading) * Math.sin(turn) * r,
      Math.cos(turn) * r,
    );
    // Springs open a little too far, then settles.
    const t = Math.min(1, this.age / 0.55) - 1;
    const size = RADIUS * (1 + 2.4 * t ** 3 + 1.4 * t ** 2);
    for (const part of [...this.holes, this.ring]) {
      part.position.copy(this.position);
      // It faces the camera, so one depth is right for the whole opening.
      part.quaternion.copy(camera.quaternion);
      part.scale.setScalar(Math.max(0.001, size));
    }
    this.ahead.set(0, 0, -1).applyQuaternion(camera.quaternion);
    this.depth = this.position.sub(camera.position).dot(this.ahead);
    if (this.depth > 3) return false;
    this.path = undefined;
    return true;
  }

  /** Prepares the shaders, so the first portal does not stall the game. */
  warm(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget,
    camera: THREE.Camera,
  ) {
    renderer.setRenderTarget(target);
    renderer.compile(this.mask, camera);
    renderer.compile(this.rim, camera);
    renderer.setRenderTarget(null);
  }

  dispose() {
    for (const { geometry, material } of [...this.holes, this.ring]) {
      geometry.dispose();
      (material as THREE.Material).dispose();
    }
  }
}

/** Draws the world, and the next world inside the portal while one is open. */
export class PortalPass extends RenderPass {
  constructor(
    private readonly world: THREE.Scene,
    private readonly eye: THREE.PerspectiveCamera,
    private readonly portal: Portal,
    /** Dresses the scene as the next world, or as the current one. */
    private readonly dress: (next: boolean) => void,
  ) {
    super(world, eye);
  }

  render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    delta: number,
    masked: boolean,
  ) {
    super.render(renderer, writeBuffer, readBuffer, delta, masked);
    if (!this.portal.open) return;
    const { eye, world, portal } = this;
    const { autoClear, shadowMap } = renderer;
    const { stencil } = renderer.state.buffers;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    renderer.render(portal.mask, eye);

    // Everything nearer than the opening belongs to this side of it.
    const { near } = eye;
    eye.near = Math.max(near, portal.depth);
    eye.updateProjectionMatrix();
    const fog = world.fog as THREE.Fog;
    const clear = { near: fog.near, far: fog.far };
    // Looking through a window, the haze starts behind the glass.
    fog.near += portal.depth * 0.6;
    fog.far += portal.depth * 0.6;
    this.dress(true);
    shadowMap.autoUpdate = false;
    stencil.setTest(true);
    stencil.setFunc(THREE.EqualStencilFunc, 1, 0xffffffff);
    stencil.setOp(THREE.KeepStencilOp, THREE.KeepStencilOp, THREE.KeepStencilOp);
    stencil.setLocked(true);
    renderer.render(world, eye);
    stencil.setLocked(false);
    stencil.setTest(false);
    shadowMap.autoUpdate = true;
    this.dress(false);
    Object.assign(fog, clear);
    eye.near = near;
    eye.updateProjectionMatrix();

    renderer.render(portal.rim, eye);
    renderer.autoClear = autoClear;
  }
}

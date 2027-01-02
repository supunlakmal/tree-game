import * as THREE from "three";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { PLANET_RADIUS } from "./config";
import type { Gate } from "./gate";
import type { Side } from "./trip";

/** Two fit side by side. */
const RADIUS = 38;
const HEIGHT = 27;
/** The ring and its glow reach past the opening. */
const REACH = 1.5;

const vertexShader = `
  varying vec2 vPoint;
  void main() {
    vPoint = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** One of the two openings. Where they stand is up to the Gate. */
export class Portal {
  open = false;
  private age = 0;
  /** How far in front of the camera the opening is. */
  depth = 0;
  private size = 1;
  /** The opening and its ring, part of the world on this side. */
  readonly group = new THREE.Group();
  /** The next world, drawn small. */
  readonly picture = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    resolveDepthBuffer: false,
  });
  private readonly center = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly glass: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>;

  constructor() {
    this.glass = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64),
      new THREE.ShaderMaterial({
        uniforms: {
          uPicture: { value: this.picture.texture },
          // From a pixel on the screen to a place in the picture.
          uMap: { value: new THREE.Vector4(0, 0, 1, 1) },
        },
        vertexShader,
        fragmentShader: `
          uniform sampler2D uPicture;
          uniform vec4 uMap;
          void main() {
            vec2 spot = (gl_FragCoord.xy - uMap.xy) * uMap.zw;
            gl_FragColor = vec4(texture2D(uPicture, spot).rgb, 1.0);
          }
        `,
      }),
    );
    this.glass.frustumCulled = false;
    this.ring = new THREE.Mesh(
      // Leaves out the middle, where there is nothing to see.
      new THREE.RingGeometry(0.62, REACH, 64, 1),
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
              ? exp(off * 9.0) * smoothstep(0.62, 0.8, r) * (0.22 + 0.16 * sin(r * 40.0 - uTime * 10.0 + a * 3.0))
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
    this.group.add(this.glass, this.ring);
    this.group.visible = false;
  }

  /** Whether the next world can be seen through it, or only the ring. */
  set clear(clear: boolean) {
    this.glass.visible = clear;
  }
  get clear() {
    return this.open && this.glass.visible;
  }

  start(color: number) {
    this.open = true;
    this.age = 0;
    this.group.visible = true;
    this.ring.material.uniforms.uColor.value.set(color);
  }

  close() {
    this.open = this.group.visible = false;
  }

  /** True once the camera is through. */
  update(
    frame: number,
    gate: Gate,
    side: Side,
    jumpHeight: number,
    camera: THREE.Camera,
  ) {
    this.age += frame;
    this.ring.material.uniforms.uTime.value += frame;
    const { distance } = gate;
    const heading = gate.headingOf(side);
    const turn = distance / PLANET_RADIUS;
    // Rises to meet a jumping car.
    const lift =
      jumpHeight * (1 - THREE.MathUtils.smoothstep(distance, 40, 240));
    const r = PLANET_RADIUS + HEIGHT + lift;
    this.position.set(
      Math.cos(heading) * Math.sin(turn) * r,
      -Math.sin(heading) * Math.sin(turn) * r,
      Math.cos(turn) * r,
    );
    // Springs open a little too far, then settles.
    const t = Math.min(1, this.age / 0.55) - 1;
    let size = RADIUS * (1 + 2.4 * t ** 3 + 1.4 * t ** 2);
    const taken = gate.side === side;
    // The one not taken closes, and the other opens wide.
    if (gate.locked) {
      const near = 1 - THREE.MathUtils.smoothstep(distance, 20, 110);
      size *= taken ? 1 + 0.3 * near : 1 - near;
    }
    this.size = Math.max(0.001, size);
    this.group.position.copy(this.position);
    // It faces the camera, so one depth is right for the whole opening.
    this.group.quaternion.copy(camera.quaternion);
    this.group.scale.setScalar(this.size);
    this.group.visible = this.size > 1;
    this.ahead.set(0, 0, -1).applyQuaternion(camera.quaternion);
    this.depth = this.position.sub(camera.position).dot(this.ahead);
    return taken && gate.locked && this.depth <= 3;
  }

  /**
   * Points the camera at just the part of the screen that the opening covers,
   * and fits that part into the picture. False when it is out of sight.
   */
  frame(eye: THREE.PerspectiveCamera, width: number, height: number) {
    eye.updateMatrixWorld();
    const { x, y } = this.center.copy(this.group.position).project(eye);
    // With room to move, as the picture may be from the frame before.
    const tall =
      (this.size * 1.1) / (this.depth * Math.tan((eye.fov * Math.PI) / 360));
    const wide = tall / eye.aspect;
    const clip = THREE.MathUtils.clamp;
    const left = Math.floor((clip(x - wide, -1, 1) / 2 + 0.5) * width);
    const right = Math.ceil((clip(x + wide, -1, 1) / 2 + 0.5) * width);
    const low = Math.floor((clip(y - tall, -1, 1) / 2 + 0.5) * height);
    const high = Math.ceil((clip(y + tall, -1, 1) / 2 + 0.5) * height);
    const w = right - left;
    const h = high - low;
    if (w < 2 || h < 2) return false;
    const { picture } = this;
    // Sharp while it is small on screen, softer once it fills the view.
    const fit = Math.min(1, picture.width / w, picture.height / h);
    const across = Math.max(1, Math.floor(w * fit));
    const up = Math.max(1, Math.floor(h * fit));
    picture.viewport.set(0, 0, across, up);
    picture.scissor.copy(picture.viewport);
    picture.scissorTest = true;
    eye.setViewOffset(width, height, left, height - high, w, h);
    this.glass.material.uniforms.uMap.value.set(
      left,
      low,
      across / w / picture.width,
      up / h / picture.height,
    );
    return true;
  }

  dispose() {
    this.picture.dispose();
    for (const { geometry, material } of [this.glass, this.ring]) {
      geometry.dispose();
      material.dispose();
    }
  }
}

/**
 * Draws the world behind a portal into it, and then the world around the car.
 * With two portals open they take turns, so it never costs more than one.
 */
export class PortalPass extends RenderPass {
  private width = 1;
  private height = 1;
  private turn: Side = 0;

  constructor(
    private readonly world: THREE.Scene,
    private readonly eye: THREE.PerspectiveCamera,
    private readonly portals: [Portal, Portal],
    /** Size of the picture in the portal, compared to the screen. */
    private readonly detail: number,
    /** Dresses the scene as the place behind a portal, or as this one. */
    private readonly dress: (side?: Side) => void,
  ) {
    super(world, eye);
  }

  setSize(width: number, height: number) {
    this.width = Math.floor(width);
    this.height = Math.floor(height);
    for (const { picture } of this.portals)
      picture.setSize(
        Math.ceil(width * this.detail),
        Math.ceil(height * this.detail),
      );
  }

  /** Draws everything once, so the first portal does not stall the game. */
  warm(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) {
    renderer.setRenderTarget(target);
    // Also what is hidden for now, like the effects of the power-ups.
    renderer.compile(this.world, this.eye);
    for (const { picture } of this.portals) {
      renderer.setRenderTarget(picture);
      renderer.render(this.world, this.eye);
    }
    for (const { group } of this.portals) group.visible = true;
    renderer.setRenderTarget(target);
    renderer.render(this.world, this.eye);
    for (const { group } of this.portals) group.visible = false;
    renderer.setRenderTarget(null);
  }

  render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    delta: number,
    masked: boolean,
  ) {
    this.turn = this.turn ? 0 : 1;
    const other: Side = this.turn ? 0 : 1;
    const ready = (side: Side) =>
      this.portals[side].clear && this.portals[side].group.visible;
    if (ready(this.turn)) this.look(renderer, this.turn);
    else if (ready(other)) this.look(renderer, other);
    super.render(renderer, writeBuffer, readBuffer, delta, masked);
  }

  private look(renderer: THREE.WebGLRenderer, side: Side) {
    const { eye, world, portals } = this;
    const portal = portals[side];
    const { near, aspect } = eye;
    if (!portal.frame(eye, this.width, this.height)) return;
    // Everything nearer than the opening belongs to this side of it.
    eye.near = Math.max(near, portal.depth);
    eye.updateProjectionMatrix();
    const fog = world.fog as THREE.Fog;
    const clear = { near: fog.near, far: fog.far };
    // Looking through a window, the haze starts behind the glass.
    fog.near += portal.depth * 0.6;
    fog.far += portal.depth * 0.6;
    const { shadowMap } = renderer;
    const { autoUpdate } = shadowMap;
    // The shadows of the last frame will do.
    shadowMap.autoUpdate = false;
    const shown = portals.map(({ group }) => group.visible);
    for (const { group } of portals) group.visible = false;
    this.dress(side);
    renderer.setRenderTarget(portal.picture);
    renderer.render(world, eye);
    this.dress();
    portals.forEach(({ group }, i) => (group.visible = shown[i]));
    shadowMap.autoUpdate = autoUpdate;
    Object.assign(fog, clear);
    eye.near = near;
    eye.clearViewOffset();
    eye.aspect = aspect;
    eye.updateProjectionMatrix();
  }
}

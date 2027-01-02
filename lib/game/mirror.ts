import * as THREE from "three";
import { PLANET_RADIUS } from "./config";

/**
 * Draws the world upside down for puddles and ice. Only right near the car,
 * where the planet is almost flat, so the ground fades it out with distance.
 */
export class Mirror {
  /** What the ground shader reads. */
  readonly uniforms: Record<string, { value: unknown }>;
  private readonly strength = { value: 0 };
  private readonly flip = { value: new THREE.Matrix4() };
  readonly picture = new THREE.WebGLRenderTarget(1, 1);
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly ahead = new THREE.Vector3();
  private readonly top = new THREE.Vector3();
  /** From the planet to the last drawn picture. */
  private readonly drawn = new THREE.Matrix4();
  private readonly toPlanet = new THREE.Matrix4();
  private turn = false;

  constructor() {
    this.uniforms = {
      uMirror: this.strength,
      uFlip: this.flip,
      tMirror: { value: this.picture.texture },
    };
  }

  setSize(width: number, height: number) {
    this.picture.setSize(
      Math.max(1, Math.round(width / 3)),
      Math.max(1, Math.round(height / 3)),
    );
  }

  /** `hidden` are things that lie on the ground. */
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    planet: THREE.Object3D,
    hidden: THREE.Object3D[],
    on: boolean,
    frame: number,
  ) {
    const ease = 1 - Math.exp(-6 * frame);
    this.strength.value += ((on ? 1 : 0) - this.strength.value) * ease;
    if (this.strength.value < 0.01) this.strength.value = 0;
    if (!this.strength.value) {
      this.turn = false;
      return;
    }
    const { eye, ahead, top } = this;
    camera.updateMatrixWorld();
    planet.updateMatrixWorld();
    this.toPlanet
      .copy(planet.matrixWorld)
      .invert()
      .multiply(camera.matrixWorld);
    // Every second picture is enough, as the old one moves with the ground.
    this.turn = !this.turn;
    if (!this.turn) {
      this.flip.value.multiplyMatrices(this.drawn, this.toPlanet);
      return;
    }
    eye.position.copy(camera.position);
    eye.position.z = 2 * PLANET_RADIUS - camera.position.z;
    camera.getWorldDirection(ahead).setZ(-ahead.z);
    top.set(0, 1, 0).applyQuaternion(camera.quaternion);
    // A mirrored picture is also turned left to right, which the ground
    // undoes by looking up each spot where this camera sees it.
    eye.up.set(-top.x, -top.y, top.z);
    eye.lookAt(ahead.add(eye.position));
    eye.near = camera.near;
    eye.far = camera.far;
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    eye.updateMatrixWorld();
    this.drawn
      .multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
      .multiply(planet.matrixWorld);
    this.flip.value.multiplyMatrices(this.drawn, this.toPlanet);
    const shown = hidden.map(({ visible }) => visible);
    for (const object of hidden) object.visible = false;
    const { shadowMap } = renderer;
    const { autoUpdate } = shadowMap;
    // The shadows of the last frame will do.
    shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.picture);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    shadowMap.autoUpdate = autoUpdate;
    hidden.forEach((object, i) => (object.visible = shown[i]));
  }

  dispose() {
    this.picture.dispose();
  }
}

import type * as THREE from "three";

type Shader = THREE.WebGLProgramParametersWithUniforms;

/**
 * Presses down very bright light, as an eye or a camera would, so nothing in
 * the headlights turns white. Shades below the knee stay as they are and the
 * colour is kept. `most` may be any GLSL expression.
 */
export function softLimit(shader: Shader, knee: number, most: string) {
  const from = knee.toFixed(2);
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `{
      float bright = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
      float room = ${most} - ${from};
      if (bright > ${from}) outgoingLight *=
        (${from} + room * (1.0 - exp((${from} - bright) / room))) / bright;
    }
    #include <opaque_fragment>`,
  );
}

/** For things on the ground that get no other change to their shader. */
export function soften<T extends THREE.Material>(material: T) {
  material.onBeforeCompile = (shader) => softLimit(shader, 0.7, "1.15");
  return material;
}

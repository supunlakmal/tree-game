import * as THREE from "three";

type Kind = Pick<THREE.RenderTargetOptions, "type" | "format">;

/**
 * How to store pictures that are brighter than a screen. The first choice
 * needs half the memory traffic, which is what slows down small graphics
 * chips most. Devices that know none of these get an ordinary picture.
 */
export function brightPicture(renderer: THREE.WebGLRenderer): Kind {
  const { extensions } = renderer;
  if (extensions.has("EXT_color_buffer_float"))
    return { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };
  return exactPicture(renderer);
}

/** With transparency, and more exact. */
export function exactPicture({ extensions }: THREE.WebGLRenderer): Kind {
  const half =
    extensions.has("EXT_color_buffer_float") ||
    extensions.has("EXT_color_buffer_half_float");
  return {
    type: half ? THREE.HalfFloatType : THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
  };
}

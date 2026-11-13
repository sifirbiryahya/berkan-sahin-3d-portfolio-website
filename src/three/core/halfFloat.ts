import type { WebGLRenderer } from "three";

/** Either extension makes half-float colour buffers renderable on WebGL2. */
const HALF_FLOAT_EXTENSIONS = ["EXT_color_buffer_float", "EXT_color_buffer_half_float"] as const;

/**
 * Can this renderer draw into half-float targets? The composer's buffers, the environment's PMREM
 * and the window's cube map are half-float; without a renderable format they would stay black.
 */
export function canRenderHalfFloat(gl: WebGLRenderer): boolean {
  return HALF_FLOAT_EXTENSIONS.some((name) => gl.extensions.has(name));
}

import type { Camera, Object3D, Scene, WebGLRenderer } from "three";

/**
 * Without this extension `compileAsync` would only wait a fixed time (and three logs a warning),
 * so the precompile is skipped there and the first frame compiles as it always did.
 */
export const PARALLEL_COMPILE_EXTENSION = "KHR_parallel_shader_compile";

/**
 * Compiles the shaders of `content` (a freshly built part of the scene) in parallel, before it is
 * first drawn, so the frame that first shows it does not stall on one program after another. The
 * `lights` object (the whole scene) says which lights the programs are made for. Never rejects: a
 * failed precompile only costs the stall it was meant to avoid. Resolves at once where the browser
 * has no parallel compile.
 */
export function precompileAsync(
  gl: Pick<WebGLRenderer, "extensions" | "compileAsync">,
  content: Object3D,
  camera: Camera,
  lights: Scene,
): Promise<void> {
  if (!gl.extensions.has(PARALLEL_COMPILE_EXTENSION)) return Promise.resolve();
  return new Promise<unknown>((resolve) => resolve(gl.compileAsync(content, camera, lights))).then(
    () => undefined,
    () => undefined,
  );
}

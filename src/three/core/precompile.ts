import type { Camera, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from "three";

import { SHADER_COMPILE_TIMEOUT_MS } from "@/config/scene";

/**
 * Without this extension `compileAsync` would only wait a fixed time (and three logs a warning),
 * so the precompile is skipped there and the first frame compiles as it always did.
 */
export const PARALLEL_COMPILE_EXTENSION = "KHR_parallel_shader_compile";

/** The slice of the renderer a precompile uses (a test passes a stand-in). */
export type PrecompileRenderer = Pick<
  WebGLRenderer,
  "extensions" | "compileAsync" | "getRenderTarget" | "setRenderTarget" | "info"
>;

/** How often the programs under way are looked at (as three's own `compileAsync` does). */
const READY_POLL_MS = 10;

interface PendingProgram {
  isReady?: () => boolean;
}

/**
 * Resolves once every program of the renderer is compiled. `compileAsync` only waits for the last
 * program of each material; one that several kinds of mesh share (plain and instanced ones) has
 * more, and the scene drawn meanwhile puts another in its place.
 */
async function allProgramsReady(gl: PrecompileRenderer): Promise<void> {
  // `isReady` is three's own, missing from its types.
  const underWay = () =>
    ((gl.info.programs ?? []) as readonly PendingProgram[]).some(
      (program) => program.isReady?.() === false,
    );
  while (underWay()) await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
}

/**
 * The post-processing composer's input buffer while it renders, else null. A material's program
 * depends on where it draws: into the canvas it is built with the renderer's tone mapping and the
 * sRGB output, into a render target (the composer's) with linear output and no tone mapping. So
 * the programs of the canvas do not serve the composer, and every one of them would compile on the
 * main thread in the composer's first frame (about 140 ms each, over two seconds in all). While a
 * target is set here, precompiles build the programs for it instead.
 */
let composerTarget: WebGLRenderTarget | null = null;

/** The composer's target (or null when it stops rendering): see `composerTarget`. */
export function setComposerTarget(target: WebGLRenderTarget | null): void {
  composerTarget = target;
}

/** The composer's target in force now, or null. */
export function getComposerTarget(): WebGLRenderTarget | null {
  return composerTarget;
}

/**
 * Starts the parallel compile of `content`'s programs as they would be drawn into `target` (null:
 * into the canvas). three decides the programs when `compileAsync` is called, from the render
 * target bound at that moment, so the target is bound only for that call and put back after it.
 */
function compileInto(
  gl: PrecompileRenderer,
  target: WebGLRenderTarget | null,
  content: Object3D,
  camera: Camera,
  lights: Scene,
): Promise<unknown> {
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  try {
    return Promise.resolve(gl.compileAsync(content, camera, lights));
  } finally {
    gl.setRenderTarget(previous);
  }
}

/**
 * Compiles the shaders of `content` (a freshly built part of the scene) in parallel, before it is
 * first drawn, so the frame that first shows it does not stall on one program after another. The
 * `lights` object (the whole scene) says which lights the programs are made for. The programs are
 * the ones of the composer's target while it renders (`setComposerTarget`), else of the canvas.
 * Never rejects: a failed precompile only costs the stall it was meant to avoid. Resolves at once
 * where the browser has no parallel compile.
 */
export function precompileAsync(
  gl: PrecompileRenderer,
  content: Object3D,
  camera: Camera,
  lights: Scene,
): Promise<void> {
  if (!gl.extensions.has(PARALLEL_COMPILE_EXTENSION)) return Promise.resolve();
  return new Promise<unknown>((resolve) =>
    resolve(compileInto(gl, composerTarget, content, camera, lights)),
  )
    .then(() => allProgramsReady(gl))
    .catch(() => undefined);
}

/**
 * `precompileAsync` for content that is kept hidden until it is done: gives up waiting after
 * `SHADER_COMPILE_TIMEOUT_MS`, so nothing stays hidden for good.
 */
export function precompileInTime(
  gl: PrecompileRenderer,
  content: Object3D,
  camera: Camera,
  lights: Scene,
): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, SHADER_COMPILE_TIMEOUT_MS);
    void precompileAsync(gl, content, camera, lights).then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

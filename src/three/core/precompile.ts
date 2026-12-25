import {
  Scene,
  type Camera,
  type Object3D,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";

import { SHADER_COMPILE_TIMEOUT_MS, SHADER_READY_POLL_MS } from "@/config/scene";

/**
 * Without this extension a program cannot be asked whether it is done without waiting for it, so
 * the precompile is skipped there and the first frame compiles as it always did.
 */
export const PARALLEL_COMPILE_EXTENSION = "KHR_parallel_shader_compile";

/** The slice of the renderer a precompile uses (a test passes a stand-in). */
export type PrecompileRenderer = Pick<
  WebGLRenderer,
  "extensions" | "compile" | "getRenderTarget" | "setRenderTarget" | "info"
>;

interface PendingProgram {
  isReady?: () => boolean;
}

/**
 * Resolves once every program that is being compiled now is done, or after
 * `SHADER_COMPILE_TIMEOUT_MS`. three's own `compileAsync` is not used: it only waits for the last
 * program of each material (one that several kinds of mesh share, plain and instanced ones, has
 * more), and it throws out of reach of any `catch` when a material is disposed while it waits.
 */
export async function programsReady(gl: Pick<WebGLRenderer, "info">): Promise<void> {
  // `isReady` is three's own, missing from its types.
  const programs = () => (gl.info.programs ?? []) as readonly PendingProgram[];
  const compiling = new Set(programs().filter((program) => program.isReady?.() === false));
  // A program that has left the renderer's list was freed: it is not asked again.
  const underWay = () =>
    programs().some((program) => compiling.has(program) && program.isReady?.() === false);
  const deadline = performance.now() + SHADER_COMPILE_TIMEOUT_MS;
  while (underWay() && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, SHADER_READY_POLL_MS));
  }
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
 * into the canvas). three decides the programs when `compile` is called, from the render target
 * bound at that moment, so the target is bound only for that call and put back after it.
 */
export function compileInto(
  gl: Pick<WebGLRenderer, "compile" | "getRenderTarget" | "setRenderTarget">,
  target: WebGLRenderTarget | null,
  content: Object3D,
  camera: Camera,
  lights?: Scene,
): void {
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  try {
    gl.compile(content, camera, lights);
  } finally {
    gl.setRenderTarget(previous);
  }
}

/**
 * A stand-in scene of just `parts`, for a precompile of a part of the scene that brings its own
 * lights: three would count the lights of a part twice when the scene it is in is given as the
 * lights, and compile the programs of everything when the scene itself is compiled. The parts keep
 * their real parent (they are listed here, not added); fog and environment are those of `look`.
 */
export function stageOf(
  parts: readonly Object3D[],
  look: Pick<Scene, "fog" | "environment">,
): Scene {
  const stage = new Scene();
  stage.children = [...parts];
  stage.fog = look.fog;
  stage.environment = look.environment;
  return stage;
}

/**
 * Compiles the shaders of `content` (a freshly built part of the scene) in parallel, before it is
 * first drawn, so the frame that first shows it does not stall on one program after another. The
 * `lights` object (the whole scene) says which lights the programs are made for. The programs are
 * the ones of the composer's target while it renders (`setComposerTarget`), else of the canvas;
 * pass `target` for content the composer never draws.
 * Never rejects (a failed precompile only costs the stall it was meant to avoid) and gives up
 * waiting after `SHADER_COMPILE_TIMEOUT_MS`, so content hidden until then does not stay hidden.
 * Resolves at once where the browser has no parallel compile.
 */
export async function precompileAsync(
  gl: PrecompileRenderer,
  content: Object3D,
  camera: Camera,
  lights: Scene,
  target: WebGLRenderTarget | null = composerTarget,
): Promise<void> {
  if (!gl.extensions.has(PARALLEL_COMPILE_EXTENSION)) return;
  try {
    compileInto(gl, target, content, camera, lights);
    await programsReady(gl);
  } catch {
    // The first frame then compiles what is missing, as it always did.
  }
}

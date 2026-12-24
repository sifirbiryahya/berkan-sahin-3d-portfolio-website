import {
  HalfFloatType,
  Mesh,
  PMREMGenerator,
  PerspectiveCamera,
  WebGLRenderTarget,
  type Material,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";

import { ENVIRONMENT } from "@/config/lighting";
import { SHADER_COMPILE_TIMEOUT_MS } from "@/config/scene";

import { PARALLEL_COMPILE_EXTENSION } from "../core/precompile";

/**
 * The parallel compile of everything the environment light is made with (`SceneEnvironment`). The
 * filter's one shader takes most of a second to compile on Windows' D3D: drawn without this, it froze
 * the screen a moment after the square had opened (stage 19).
 */
export interface EnvironmentWarmup {
  /** The programs are there (or were given up on): the light can be made without a stall. */
  done: boolean;
  /** Frees the stand-ins; the programs live on in the materials that have used them since. */
  dispose: () => void;
}

const noop = () => undefined;

/**
 * What `draw` would put on the screen, without drawing it: `draw` gets a renderer that notes the
 * objects it is asked to render and touches neither the canvas nor the graphics card. Settings
 * that `draw` changes on it (`autoClear`, `toneMapping`) stay on the stand-in.
 */
export function recordDrawn(
  gl: WebGLRenderer,
  draw: (recorder: WebGLRenderer) => void,
): ReadonlySet<Object3D> {
  const drawn = new Set<Object3D>();
  const recorder = Object.create(gl) as WebGLRenderer;
  recorder.render = (object) => {
    drawn.add(object);
  };
  recorder.setRenderTarget = noop;
  recorder.clearDepth = noop;
  draw(recorder);
  return drawn;
}

/**
 * The filter draws one mesh per level with the same material: one of them is enough. A scene is
 * compiled whole.
 */
function withoutRepeats(drawn: ReadonlySet<Object3D>): Object3D[] {
  const seen = new Set<Material | Material[]>();
  return [...drawn].filter((object) => {
    if (!(object instanceof Mesh)) return true;
    const material = object.material as Material | Material[];
    if (seen.has(material)) return false;
    seen.add(material);
    return true;
  });
}

/**
 * Starts the compile for the environments made from `scenes` at `cubeSize`, or returns null where
 * the browser cannot compile in parallel. three keeps its programs by their source, so the
 * generator that makes the real light finds the ones compiled here, as long as these stand-ins are
 * kept: dispose of them once it has made its light. Never rejects; gives up waiting after
 * `SHADER_COMPILE_TIMEOUT_MS`.
 */
export function startEnvironmentWarmup(
  gl: WebGLRenderer,
  scenes: readonly Scene[],
  cubeSize: number,
): EnvironmentWarmup | null {
  if (!gl.extensions.has(PARALLEL_COMPILE_EXTENSION)) return null;
  const generators: PMREMGenerator[] = [];
  const targets: WebGLRenderTarget[] = [];
  const drawn = recordDrawn(gl, (recorder) => {
    const generator = new PMREMGenerator(recorder);
    generators.push(generator);
    for (const scene of scenes) {
      targets.push(
        generator.fromScene(scene, 0, ENVIRONMENT.near, ENVIRONMENT.far, { size: cubeSize }),
      );
    }
  });

  // The programs depend on where they draw: a render target takes linear colours, untoned.
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const camera = new PerspectiveCamera();
  const previous = gl.getRenderTarget();
  const compiles: Promise<unknown>[] = [];
  gl.setRenderTarget(target);
  try {
    for (const object of withoutRepeats(drawn)) compiles.push(gl.compileAsync(object, camera));
  } catch {
    // A failed warm-up only costs the stall it was meant to avoid.
  } finally {
    gl.setRenderTarget(previous);
  }

  const warmup: EnvironmentWarmup = {
    done: false,
    dispose: () => {
      clearTimeout(timer);
      for (const generator of generators) generator.dispose();
      for (const made of targets) made.dispose();
      target.dispose();
    },
  };
  const finish = () => {
    clearTimeout(timer);
    warmup.done = true;
  };
  const timer = setTimeout(finish, SHADER_COMPILE_TIMEOUT_MS);
  void Promise.all(compiles).then(finish, finish);
  return warmup;
}

import {
  BoxGeometry,
  type Color,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  type Material,
  type Object3D,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SHADER_COMPILE_TIMEOUT_MS, SHADER_READY_POLL_MS } from "@/config/scene";

import { PARALLEL_COMPILE_EXTENSION } from "../core/precompile";
import { recordDrawn, startEnvironmentWarmup } from "./environmentWarmup";

const CUBE_SIZE = 64;
const TONE_MAPPING = 4;

/** The slice of the renderer that three's generator and the warm-up use. */
function fakeGl(
  parallel = true,
  compile: () => void = () => undefined,
  programs: { isReady: () => boolean }[] = [],
) {
  let bound: WebGLRenderTarget | null = null;
  const compiled: { object: Object3D; target: WebGLRenderTarget | null }[] = [];
  const render = vi.fn();
  const gl = {
    autoClear: true,
    toneMapping: TONE_MAPPING,
    xr: { enabled: false },
    extensions: { has: (name: string) => parallel && name === PARALLEL_COMPILE_EXTENSION },
    state: { buffers: { depth: { getReversed: () => false } } },
    getClearColor: (color: Color) => color.set("#000000"),
    getRenderTarget: () => bound,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (target: WebGLRenderTarget | null) => {
      bound = target;
    },
    render,
    info: { programs },
    compile: (object: Object3D) => {
      compiled.push({ object, target: bound });
      compile();
    },
  } as unknown as WebGLRenderer;
  return { gl, render, compiled, bound: () => bound };
}

function materialsOf(objects: readonly Object3D[]): Material[] {
  return objects.flatMap((object) => (object instanceof Mesh ? [object.material as Material] : []));
}

function skyScene(): Scene {
  return new Scene().add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("recordDrawn", () => {
  it("notes what would be drawn and leaves the renderer as it was", () => {
    const { gl, render, bound } = fakeGl();
    const scene = skyScene();
    const drawn = recordDrawn(gl, (recorder) => {
      new PMREMGenerator(recorder).fromScene(scene, 0, 0.1, 100, { size: CUBE_SIZE });
      recorder.toneMapping = NoToneMapping;
    });
    expect(drawn.has(scene)).toBe(true);
    expect(render).not.toHaveBeenCalled();
    expect(bound()).toBeNull();
    expect(gl.toneMapping).toBe(TONE_MAPPING);
    expect(gl.autoClear).toBe(true);
  });
});

describe("startEnvironmentWarmup", () => {
  it("compiles the scenes and the filter's shader once each, for a render target", async () => {
    const { gl, compiled, bound } = fakeGl();
    const scenes = [skyScene(), skyScene()];
    const warmup = startEnvironmentWarmup(gl, scenes, CUBE_SIZE);
    const objects = compiled.map(({ object }) => object);
    for (const scene of scenes) expect(objects).toContain(scene);
    const materials = materialsOf(objects);
    expect(new Set(materials).size).toBe(materials.length);
    // The heavy one: without it the warm-up would be for nothing.
    expect(materials.filter((material) => material instanceof ShaderMaterial)).toHaveLength(1);
    expect(compiled.every(({ target }) => target !== null)).toBe(true);
    expect(bound()).toBeNull();
    expect(warmup?.done).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(warmup?.done).toBe(true);
  });

  it("does nothing where the browser has no parallel shader compile", () => {
    const { gl, compiled } = fakeGl(false);
    expect(startEnvironmentWarmup(gl, [skyScene()], CUBE_SIZE)).toBeNull();
    expect(compiled).toHaveLength(0);
  });

  it("is done after a failed compile, and gives up on one that never ends", async () => {
    const failed = startEnvironmentWarmup(
      fakeGl(true, () => {
        throw new Error("lost");
      }).gl,
      [skyScene()],
      CUBE_SIZE,
    );
    const stuck = startEnvironmentWarmup(
      fakeGl(true, undefined, [{ isReady: () => false }]).gl,
      [skyScene()],
      CUBE_SIZE,
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(failed?.done).toBe(true);
    expect(stuck?.done).toBe(false);
    // Freed half way: nothing is left behind that would throw later.
    stuck?.dispose();
    await vi.advanceTimersByTimeAsync(SHADER_COMPILE_TIMEOUT_MS + SHADER_READY_POLL_MS);
    expect(stuck?.done).toBe(true);
  });
});

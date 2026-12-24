import { Group, PerspectiveCamera, Scene, type WebGLRenderTarget } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SHADER_COMPILE_TIMEOUT_MS } from "@/config/scene";

import {
  PARALLEL_COMPILE_EXTENSION,
  getComposerTarget,
  precompileAsync,
  precompileInTime,
  setComposerTarget,
  type PrecompileRenderer,
} from "./precompile";

function fakeGl(
  has: boolean,
  compile: () => Promise<unknown>,
  programs: { isReady: () => boolean }[] = [],
) {
  const compileAsync = vi.fn(compile);
  let bound: WebGLRenderTarget | null = null;
  const setRenderTarget = vi.fn((target: WebGLRenderTarget | null) => {
    bound = target;
  });
  const gl = {
    extensions: { has: (name: string) => has && name === PARALLEL_COMPILE_EXTENSION },
    info: { programs },
    compileAsync,
    getRenderTarget: () => bound,
    setRenderTarget,
  } as unknown as PrecompileRenderer;
  return { gl, compileAsync, setRenderTarget, bound: () => bound };
}

afterEach(() => setComposerTarget(null));

describe("precompileAsync", () => {
  it("compiles the content against the whole scene's lights", async () => {
    const { gl, compileAsync } = fakeGl(true, () => Promise.resolve());
    const content = new Group();
    const camera = new PerspectiveCamera();
    const scene = new Scene();
    await precompileAsync(gl, content, camera, scene);
    expect(compileAsync).toHaveBeenCalledWith(content, camera, scene);
  });

  it("does nothing where the browser has no parallel shader compile", async () => {
    const { gl, compileAsync } = fakeGl(false, () => Promise.resolve());
    await precompileAsync(gl, new Group(), new PerspectiveCamera(), new Scene());
    expect(compileAsync).not.toHaveBeenCalled();
  });

  it("never rejects: a failed precompile costs only the stall it was meant to avoid", async () => {
    const { gl } = fakeGl(true, () => Promise.reject(new Error("link failed")));
    await expect(
      precompileAsync(gl, new Group(), new PerspectiveCamera(), new Scene()),
    ).resolves.toBeUndefined();
    const throwing = fakeGl(true, () => {
      throw new Error("sync");
    });
    await expect(
      precompileAsync(throwing.gl, new Group(), new PerspectiveCamera(), new Scene()),
    ).resolves.toBeUndefined();
    // Even then the renderer is handed back as it was.
    expect(throwing.bound()).toBeNull();
  });

  it("builds the programs of the composer's target while it renders, binding it only for the call", async () => {
    const target = {} as WebGLRenderTarget;
    setComposerTarget(target);
    expect(getComposerTarget()).toBe(target);
    let boundDuringCompile: WebGLRenderTarget | null | undefined;
    const fake = fakeGl(true, () => Promise.resolve());
    fake.compileAsync.mockImplementation(() => {
      boundDuringCompile = fake.bound();
      return Promise.resolve();
    });
    await precompileAsync(fake.gl, new Group(), new PerspectiveCamera(), new Scene());
    expect(boundDuringCompile).toBe(target);
    expect(fake.bound()).toBeNull();
  });

  it("builds the canvas's programs when no composer renders", async () => {
    let boundDuringCompile: WebGLRenderTarget | null | undefined;
    const fake = fakeGl(true, () => Promise.resolve());
    fake.compileAsync.mockImplementation(() => {
      boundDuringCompile = fake.bound();
      return Promise.resolve();
    });
    await precompileAsync(fake.gl, new Group(), new PerspectiveCamera(), new Scene());
    expect(boundDuringCompile).toBeNull();
  });
});

describe("precompileAsync with programs that share a material", () => {
  it("waits for every program, not only the ones three waits for", async () => {
    vi.useFakeTimers();
    try {
      let ready = false;
      const { gl } = fakeGl(true, () => Promise.resolve(), [
        { isReady: () => true },
        { isReady: () => ready },
      ]);
      const done = vi.fn();
      void precompileAsync(gl, new Group(), new PerspectiveCamera(), new Scene()).then(done);
      await vi.advanceTimersByTimeAsync(100);
      expect(done).not.toHaveBeenCalled();
      ready = true;
      await vi.advanceTimersByTimeAsync(100);
      expect(done).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("precompileInTime", () => {
  it("does not wait for good for a compile that never ends", async () => {
    vi.useFakeTimers();
    try {
      const { gl } = fakeGl(true, () => new Promise(() => undefined));
      const done = vi.fn();
      void precompileInTime(gl, new Group(), new PerspectiveCamera(), new Scene()).then(done);
      await vi.advanceTimersByTimeAsync(SHADER_COMPILE_TIMEOUT_MS - 1);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

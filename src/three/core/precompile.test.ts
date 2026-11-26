import { Group, PerspectiveCamera, Scene, type WebGLRenderer } from "three";
import { describe, expect, it, vi } from "vitest";

import { PARALLEL_COMPILE_EXTENSION, precompileAsync } from "./precompile";

function fakeGl(has: boolean, compile: () => Promise<unknown>) {
  const compileAsync = vi.fn(compile);
  const gl = {
    extensions: { has: (name: string) => has && name === PARALLEL_COMPILE_EXTENSION },
    compileAsync,
  } as unknown as Pick<WebGLRenderer, "extensions" | "compileAsync">;
  return { gl, compileAsync };
}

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
  });
});

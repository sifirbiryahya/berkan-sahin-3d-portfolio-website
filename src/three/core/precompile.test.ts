import {
  FogExp2,
  Group,
  PerspectiveCamera,
  PointLight,
  Scene,
  Texture,
  type Object3D,
  type WebGLRenderTarget,
} from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SHADER_COMPILE_TIMEOUT_MS, SHADER_READY_POLL_MS } from "@/config/scene";

import {
  PARALLEL_COMPILE_EXTENSION,
  getComposerTarget,
  precompileAsync,
  setComposerTarget,
  stageOf,
  type PrecompileRenderer,
} from "./precompile";

function fakeGl(
  has: boolean,
  compile: () => void = () => undefined,
  programs: { isReady: () => boolean }[] = [],
) {
  const compileFn = vi.fn(compile);
  let bound: WebGLRenderTarget | null = null;
  const setRenderTarget = vi.fn((target: WebGLRenderTarget | null) => {
    bound = target;
  });
  const gl = {
    extensions: { has: (name: string) => has && name === PARALLEL_COMPILE_EXTENSION },
    info: { programs },
    compile: compileFn,
    getRenderTarget: () => bound,
    setRenderTarget,
  } as unknown as PrecompileRenderer;
  return { gl, compile: compileFn, setRenderTarget, bound: () => bound };
}

afterEach(() => setComposerTarget(null));

describe("precompileAsync", () => {
  it("compiles the content against the whole scene's lights", async () => {
    const { gl, compile } = fakeGl(true);
    const content = new Group();
    const camera = new PerspectiveCamera();
    const scene = new Scene();
    await precompileAsync(gl, content, camera, scene);
    expect(compile).toHaveBeenCalledWith(content, camera, scene);
  });

  it("does nothing where the browser has no parallel shader compile", async () => {
    const { gl, compile } = fakeGl(false);
    await precompileAsync(gl, new Group(), new PerspectiveCamera(), new Scene());
    expect(compile).not.toHaveBeenCalled();
  });

  it("never rejects: a failed precompile costs only the stall it was meant to avoid", async () => {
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
    const fake = fakeGl(true);
    fake.compile.mockImplementation(() => {
      boundDuringCompile = fake.bound();
    });
    await precompileAsync(fake.gl, new Group(), new PerspectiveCamera(), new Scene());
    expect(boundDuringCompile).toBe(target);
    expect(fake.bound()).toBeNull();
  });

  it("builds the canvas's programs for content the composer never draws", async () => {
    setComposerTarget({} as WebGLRenderTarget);
    let boundDuringCompile: WebGLRenderTarget | null | undefined;
    const fake = fakeGl(true);
    fake.compile.mockImplementation(() => {
      boundDuringCompile = fake.bound();
    });
    await precompileAsync(fake.gl, new Group(), new PerspectiveCamera(), new Scene(), null);
    expect(boundDuringCompile).toBeNull();
  });

  it("builds the canvas's programs when no composer renders", async () => {
    let boundDuringCompile: WebGLRenderTarget | null | undefined;
    const fake = fakeGl(true);
    fake.compile.mockImplementation(() => {
      boundDuringCompile = fake.bound();
    });
    await precompileAsync(fake.gl, new Group(), new PerspectiveCamera(), new Scene());
    expect(boundDuringCompile).toBeNull();
  });
});

describe("stageOf", () => {
  it("lists the parts with their lights and the look, and leaves them where they are", () => {
    const scene = new Scene();
    const shown = new Group();
    const light = new PointLight();
    shown.add(light);
    const other = new Group();
    scene.add(shown, other);
    const look = { fog: new FogExp2(0xffffff, 0.1), environment: new Texture() };

    const stage = stageOf([shown], look);
    const seen: Object3D[] = [];
    stage.traverseVisible((object) => seen.push(object));
    expect(seen).toEqual([stage, shown, light]);
    expect(stage.fog).toBe(look.fog);
    expect(stage.environment).toBe(look.environment);
    expect(shown.parent).toBe(scene);
    expect(scene.children).toEqual([shown, other]);
  });
});

describe("waiting for the programs", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function start(programs: { isReady: () => boolean }[]) {
    const done = vi.fn();
    const { gl } = fakeGl(true, undefined, programs);
    void precompileAsync(gl, new Group(), new PerspectiveCamera(), new Scene()).then(done);
    return done;
  }

  it("waits for every program, not only the last one of each material", async () => {
    let ready = false;
    const done = start([{ isReady: () => true }, { isReady: () => ready }]);
    await vi.advanceTimersByTimeAsync(100);
    expect(done).not.toHaveBeenCalled();
    ready = true;
    await vi.advanceTimersByTimeAsync(100);
    expect(done).toHaveBeenCalledOnce();
  });

  it("does not wait for a program that started later, nor ask one that was freed", async () => {
    const freed = { isReady: vi.fn(() => false) };
    const programs = [freed];
    const done = start(programs);
    await vi.advanceTimersByTimeAsync(100);
    expect(done).not.toHaveBeenCalled();
    programs.splice(0, 1, { isReady: vi.fn(() => false) });
    freed.isReady.mockClear();
    await vi.advanceTimersByTimeAsync(100);
    expect(done).toHaveBeenCalledOnce();
    expect(freed.isReady).not.toHaveBeenCalled();
  });

  it("does not wait for good for a compile that never ends", async () => {
    const done = start([{ isReady: () => false }]);
    await vi.advanceTimersByTimeAsync(SHADER_COMPILE_TIMEOUT_MS - 1);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(SHADER_READY_POLL_MS);
    expect(done).toHaveBeenCalledOnce();
  });
});

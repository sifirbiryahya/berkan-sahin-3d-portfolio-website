import { Texture, type BufferGeometry } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WORLD_BUILD_UNCLAIMED_TTL_MS } from "@/config/scene";
import * as buildWorld from "@/three/builders/buildWorld";
import { meshesOf } from "@/three/builders/testing";
import { createFlatMaterialSet, type MaterialSet } from "@/three/materials/createMaterialSet";

import {
  acquireWorldBuild,
  cachedWorldBuilds,
  clearWorldBuilds,
  worldBuildKey,
  type WorldBuildHooks,
} from "./worldBuildCache";

// The real builders, with the two entry points the cache calls made switchable per test.
vi.mock("@/three/builders/buildWorld", async (importOriginal) => {
  const actual = await importOriginal<typeof buildWorld>();
  return {
    ...actual,
    createWorldGroup: vi.fn(actual.createWorldGroup),
    worldBuildStages: vi.fn(actual.worldBuildStages),
  };
});

const instant: WorldBuildHooks = { yieldToMain: () => Promise.resolve() };

function create() {
  return { materials: createFlatMaterialSet(), textures: [new Texture()] };
}

/** A material set whose first use throws: the first build stage that touches it fails. */
function failingMaterials(): MaterialSet {
  return new Proxy({} as MaterialSet, {
    get: () => {
      throw new Error("broken materials");
    },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  clearWorldBuilds();
  vi.useRealTimers();
});

describe("worldBuildKey", () => {
  it("depends on the files, the anisotropy and the tier", () => {
    expect(worldBuildKey(["a"], 4, 1, "medium")).not.toBe(worldBuildKey(["a"], 4, 1, "high"));
    expect(worldBuildKey(["a", "b"], 4)).not.toBe(worldBuildKey(["a", "b"], 8));
    expect(worldBuildKey(["a", "b"], 4)).not.toBe(worldBuildKey(["a"], 4));
    expect(worldBuildKey(["a", "b"], 4)).toBe(worldBuildKey(["a", "b"], 4));
  });
});

describe("acquireWorldBuild", () => {
  it("builds once per key: a second acquire gets the same build and does not call create", async () => {
    const make = vi.fn(create);
    const first = acquireWorldBuild("k", make, instant);
    const second = acquireWorldBuild("k", make, instant);
    expect(second).toBe(first);
    expect(make).toHaveBeenCalledTimes(1);
    expect(first.result).toBeNull();
    const built = await first.promise;
    expect(first.result).toBe(built);
    expect(built.world.children.length).toBeGreaterThan(0);
  });

  it("reports progress up to 1 and the build time once", async () => {
    const onProgress = vi.fn();
    const onBuilt = vi.fn();
    const build = acquireWorldBuild("k", create, { ...instant, onProgress, onBuilt });
    await build.promise;
    expect(onProgress).toHaveBeenLastCalledWith(1);
    expect(onBuilt).toHaveBeenCalledTimes(1);
  });

  it("frees geometries and textures one tick after the last release", async () => {
    const build = acquireWorldBuild("k", create, instant);
    const built = await build.promise;
    const geometries = new Set<BufferGeometry>(meshesOf(built.world).map((mesh) => mesh.geometry));
    const geometrySpies = [...geometries].map((geometry) => vi.spyOn(geometry, "dispose"));
    const textureSpy = vi.spyOn(built.textures[0] as Texture, "dispose");

    const release = build.retain();
    release();
    for (const spy of geometrySpies) expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    for (const spy of geometrySpies) expect(spy).toHaveBeenCalledTimes(1);
    expect(textureSpy).toHaveBeenCalledTimes(1);
    expect(cachedWorldBuilds()).toBe(0);
    expect(build.result).toBeNull();
  });

  it("keeps a texture that another build (a rebuild for another tier) still holds", async () => {
    const shared = new Texture();
    const spy = vi.spyOn(shared, "dispose");
    const first = acquireWorldBuild(
      "first",
      () => ({ materials: createFlatMaterialSet(), textures: [shared] }),
      instant,
    );
    const second = acquireWorldBuild(
      "second",
      () => ({ materials: createFlatMaterialSet(), textures: [shared] }),
      instant,
    );
    await Promise.all([first.promise, second.promise]);

    first.retain()();
    vi.advanceTimersByTime(0);
    expect(spy).not.toHaveBeenCalled();
    second.retain()();
    vi.advanceTimersByTime(0);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("survives a StrictMode release followed by a retain in the same tick", async () => {
    const build = acquireWorldBuild("k", create, instant);
    await build.promise;
    const release = build.retain();
    release();
    const again = build.retain();
    vi.advanceTimersByTime(WORLD_BUILD_UNCLAIMED_TTL_MS);
    expect(cachedWorldBuilds()).toBe(1);
    expect(build.result).not.toBeNull();
    again();
    vi.advanceTimersByTime(0);
    expect(cachedWorldBuilds()).toBe(0);
  });

  it("ignores a second call of the same release function", async () => {
    const build = acquireWorldBuild("k", create, instant);
    await build.promise;
    const first = build.retain();
    const second = build.retain();
    first();
    first();
    vi.advanceTimersByTime(0);
    expect(cachedWorldBuilds()).toBe(1);
    second();
    vi.advanceTimersByTime(0);
    expect(cachedWorldBuilds()).toBe(0);
  });

  it("frees a finished build nobody retained after the unclaimed time-to-live", async () => {
    const build = acquireWorldBuild("k", create, instant);
    await build.promise;
    expect(cachedWorldBuilds()).toBe(1);
    vi.advanceTimersByTime(WORLD_BUILD_UNCLAIMED_TTL_MS);
    expect(cachedWorldBuilds()).toBe(0);
  });

  it("starts a fresh build for the same key after the old one was freed", async () => {
    const first = acquireWorldBuild("k", create, instant);
    await first.promise;
    first.dispose();
    const second = acquireWorldBuild("k", create, instant);
    expect(second).not.toBe(first);
    const built = await second.promise;
    expect(built.world.children.length).toBeGreaterThan(0);
  });

  it("cancels a running build when it is disposed and does not report it as built", async () => {
    const onBuilt = vi.fn();
    const build = acquireWorldBuild("k", create, { ...instant, onBuilt });
    build.dispose();
    await expect(build.promise).rejects.toThrow();
    expect(onBuilt).not.toHaveBeenCalled();
    expect(cachedWorldBuilds()).toBe(0);
  });

  it("drops the build and rejects when a stage fails", async () => {
    const broken = acquireWorldBuild(
      "k",
      () => ({ materials: failingMaterials(), textures: [] }),
      instant,
    );
    await expect(broken.promise).rejects.toThrow("broken materials");
    expect(cachedWorldBuilds()).toBe(0);
  });

  describe("when setting up the build throws", () => {
    function resources() {
      const materials = createFlatMaterialSet();
      const texture = new Texture();
      const disposals = [
        vi.spyOn(texture, "dispose"),
        ...Object.values(materials).map((material) => vi.spyOn(material, "dispose")),
      ];
      return { materials, textures: [texture], disposals };
    }

    it("frees the materials and textures it was handed when the world group cannot be made", () => {
      const { disposals, ...made } = resources();
      vi.mocked(buildWorld.createWorldGroup).mockImplementationOnce(() => {
        throw new Error("no group");
      });

      expect(() => acquireWorldBuild("k", () => made, instant)).toThrow("no group");

      for (const spy of disposals) expect(spy).toHaveBeenCalled();
      expect(cachedWorldBuilds()).toBe(0);
    });

    it("frees them (and the empty world) when the stages cannot be listed", () => {
      const { disposals, ...made } = resources();
      vi.mocked(buildWorld.worldBuildStages).mockImplementationOnce(() => {
        throw new Error("no stages");
      });

      expect(() => acquireWorldBuild("k", () => made, instant)).toThrow("no stages");

      for (const spy of disposals) expect(spy).toHaveBeenCalled();
      expect(cachedWorldBuilds()).toBe(0);
    });
  });

  it("does not grow when it is acquired and released again and again", async () => {
    for (let i = 0; i < 3; i += 1) {
      const build = acquireWorldBuild("k", create, instant);
      await build.promise;
      const release = build.retain();
      release();
      vi.advanceTimersByTime(0);
      expect(cachedWorldBuilds()).toBe(0);
    }
  });
});

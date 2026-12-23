import type { Group, Texture } from "three";

import { DEFAULT_QUALITY, type QualityTier } from "@/config/quality";
import { WORLD_BUILD_UNCLAIMED_TTL_MS } from "@/config/scene";

import { worldBuildStages, createWorldGroup } from "../builders/buildWorld";
import { disposeObject3D, type Disposable } from "../geometry/dispose";
import { allMaterials, disposeMaterialSet, type MaterialSet } from "../materials/createMaterialSet";
import { holdModelSet, releaseModelSet } from "../models/modelCache";
import { emptyModelSet, type ModelSet } from "../models/modelSet";

import { runStagedBuild, type YieldFn } from "./stagedBuild";

/**
 * Everything one world build owns: the group (its geometries), the shared materials and textures,
 * and a hold on the loaded models it draws (null when it was built without any).
 */
export interface BuiltWorld {
  world: Group;
  materials: MaterialSet;
  textures: Texture[];
  models: ModelSet | null;
}

export interface WorldBuildHooks {
  /** Finished share of the staged build, 0..1. */
  onProgress?: (fraction: number) => void;
  /** The build finished after this many milliseconds (wall clock, yields included). */
  onBuilt?: (ms: number) => void;
  yieldToMain?: YieldFn | undefined;
  /** Share of the optional vegetation to build (the tier's `foliageScale`); 1 when not given. */
  foliageScale?: number;
  /** Overrides the unclaimed time-to-live (tests). */
  unclaimedTtlMs?: number;
}

/**
 * One cached, possibly still running world build. React suspends on `promise` (or reads `result`
 * once it is set). Whoever renders the world calls `retain()` from an effect and calls the returned
 * function from the cleanup.
 */
export interface WorldBuild {
  readonly key: string;
  readonly promise: Promise<BuiltWorld>;
  /** Set once the build has finished; null before that, and after `dispose()`. */
  readonly result: BuiltWorld | null;
  /**
   * Marks the build as used. The returned release frees everything one tick later unless the build
   * is retained again meanwhile (StrictMode re-runs effects of the same instance).
   */
  retain: () => () => void;
  /** Cancels a running build and frees everything now. Safe to call more than once. */
  dispose: () => void;
}

/**
 * React's `use()` reads `status` and `value` from a promise it has not seen yet. Setting them
 * ourselves means a finished build is returned at once instead of suspending one more time.
 */
type TrackedPromise<T> = Promise<T> & { status?: "fulfilled"; value?: T };

const cache = new Map<string, WorldBuild>();

/**
 * How many builds hold each texture. The loader (drei's useTexture) caches textures by URL, so a
 * rebuild for another quality tier (docs/adr/0011) shares the colour maps with the build it replaces:
 * the first one to be freed must not delete a texture the other still draws with.
 */
const textureHolders = new Map<Texture, number>();

function holdTextures(textures: readonly Texture[]): void {
  for (const texture of textures)
    textureHolders.set(texture, (textureHolders.get(texture) ?? 0) + 1);
}

function releaseTextures(textures: readonly Texture[]): void {
  for (const texture of textures) {
    const holders = (textureHolders.get(texture) ?? 1) - 1;
    if (holders > 0) {
      textureHolders.set(texture, holders);
    } else {
      textureHolders.delete(texture);
      texture.dispose();
    }
  }
}

/**
 * Cache key: the texture files and the anisotropy decide the materials, the foliage share the trees
 * and the tier the models. Two tiers can agree on all the rest (a graphics card with little
 * anisotropy): without the tier the newly loaded models would belong to no build and never be freed.
 */
export function worldBuildKey(
  urls: readonly string[],
  anisotropy: number,
  foliageScale = 1,
  tier: QualityTier = DEFAULT_QUALITY,
): string {
  return `${urls.join("|")}@${anisotropy}:${foliageScale}:${tier}`;
}

/** Number of builds currently cached (tests and diagnostics). */
export function cachedWorldBuilds(): number {
  return cache.size;
}

function freeBuilt(built: BuiltWorld): void {
  const keep = new Set<Disposable>(allMaterials(built.materials));
  disposeObject3D(built.world, keep);
  disposeMaterialSet(built.materials);
  releaseTextures(built.textures);
  if (built.models) releaseModelSet(built.models);
}

/**
 * Starts the staged build for `key`, or returns the one that is already cached (so a component
 * that suspends and renders again, or renders twice, never builds twice). `create` runs once per
 * build and makes the materials from the loaded textures.
 *
 * Lifetime: a build nobody retained is freed after the unclaimed TTL (the scene was unmounted
 * while it was loading); a retained build is freed one tick after the last release. Freeing also
 * removes it from the cache, so the next mount starts a fresh build.
 */
export function acquireWorldBuild(
  key: string,
  create: () => { materials: MaterialSet; textures: Texture[]; models?: ModelSet },
  hooks: WorldBuildHooks = {},
): WorldBuild {
  const existing = cache.get(key);
  if (existing) return existing;

  const { materials, textures, models = null } = create();
  holdTextures(textures);
  if (models) holdModelSet(models);
  // The materials and textures exist now and nothing owns them yet: if setting up the build throws
  // (before it is cached and can be freed), they would leak on the GPU. Free them and rethrow.
  let world: Group | null = null;
  try {
    world = createWorldGroup();
    return startBuild(key, { world, materials, textures, models }, hooks);
  } catch (error) {
    if (world) freeBuilt({ world, materials, textures, models });
    else {
      disposeMaterialSet(materials);
      releaseTextures(textures);
      if (models) releaseModelSet(models);
    }
    throw error;
  }
}

/** Starts the staged build of an assembled (still empty) world and caches it under `key`. */
function startBuild(key: string, built: BuiltWorld, hooks: WorldBuildHooks): WorldBuild {
  const { materials } = built;
  const abort = new AbortController();
  const ttlMs = hooks.unclaimedTtlMs ?? WORLD_BUILD_UNCLAIMED_TTL_MS;
  let holders = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let result: BuiltWorld | null = null;
  let freed = false;

  const free = () => {
    if (freed) return;
    freed = true;
    clearTimeout(timer);
    abort.abort();
    result = null;
    if (cache.get(key) === build) cache.delete(key);
    freeBuilt(built);
  };

  const promise: TrackedPromise<BuiltWorld> = runStagedBuild(
    built.world,
    worldBuildStages(materials, {
      foliageScale: hooks.foliageScale ?? 1,
      models: built.models ?? emptyModelSet(),
    }),
    {
      signal: abort.signal,
      onProgress: hooks.onProgress,
      yieldToMain: hooks.yieldToMain,
    },
  ).then(
    (outcome) => {
      if (!outcome.completed) throw new Error("The world build was cancelled");
      result = built;
      promise.status = "fulfilled";
      promise.value = built;
      hooks.onBuilt?.(outcome.ms);
      // Nobody mounted it yet: if nobody does, it must not stay alive forever.
      if (holders === 0) timer = setTimeout(free, ttlMs);
      return built;
    },
    (error: unknown) => {
      free();
      throw error;
    },
  );
  // A build nobody waits for (unmounted while loading) must not report an unhandled rejection.
  promise.catch(() => undefined);

  const build: WorldBuild = {
    key,
    promise,
    get result() {
      return result;
    },
    retain: () => {
      clearTimeout(timer);
      holders += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holders -= 1;
        if (holders === 0) timer = setTimeout(free, 0);
      };
    },
    dispose: free,
  };
  cache.set(key, build);
  return build;
}

/** Frees and forgets every cached build (tests, hot reload). */
export function clearWorldBuilds(): void {
  for (const build of [...cache.values()]) build.dispose();
}

import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { use, useEffect, useMemo, useRef } from "react";
import type { Group, Material, MeshStandardMaterial, Texture } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import type { TextureName } from "@/config/materials";
import { WORLD_MODEL_IDS } from "@/config/models";

import { loadTracker } from "../core/loadTracker";
import { getProbe } from "../core/probe";
import {
  allMaterials,
  createMaterialSet,
  type MaterialSet,
  type TextureMaps,
} from "../materials/createMaterialSet";
import { configureTexture, listTextureFiles } from "../materials/textures";
import { loadModelSet } from "../models/modelCache";
import { emptyModelSet, type ModelSet } from "../models/modelSet";

import { acquireWorldBuild, worldBuildKey, type WorldBuildHooks } from "./worldBuildCache";

/** Stands in for the models of a world that was built without any (one object, so effects keep their identity). */
const NO_MODELS = emptyModelSet();

export interface WorldResources {
  world: Group;
  materials: MaterialSet;
  /** The baked models the world was built with (the districts and the boat draw from them too). */
  models: ModelSet;
}

/**
 * Reports the staged build into the loading percentage and the probe's timing. Module level on
 * purpose: one object for every mount, so the cached build (which keeps the hooks it was started
 * with) never calls into a stale closure.
 */
const BUILD_HOOKS: WorldBuildHooks = {
  onProgress: (fraction) => loadTracker.report("build", fraction),
  onBuilt: (ms) => {
    getProbe().timing.buildMs = Math.round(ms);
  },
};

/** The models' share of the loading percentage (module level, like the build hooks). */
const reportModelProgress = (fraction: number) => loadTracker.report("models", fraction);

/** A material that can carry a normal map (the stone, roof and rock materials). */
function hasNormalMap(material: Material): material is MeshStandardMaterial {
  return "normalMap" in material;
}

/**
 * The single owner of the scene's GPU resources: textures, the shared material set and the built
 * world (all its geometries). It suspends while the textures and the baked models load (drei's
 * `useTexture`, `loadModelSet`; both downloads run at the same time) and while the world is built in
 * small stages (`worldBuildCache`, so the main thread is handed back between
 * them), and frees everything on unmount.
 *
 * Disposal is deferred by one tick and cancelled when the component retains the build again:
 * React's StrictMode runs effect cleanups and re-runs the effects of the same instance on mount,
 * and the cached resources must survive that.
 *
 * Two tiers, on purpose (docs/adr/0011, addendum):
 * - `buildTier` decides what is built into the world: which texture files (normal maps), their
 *   anisotropy and the share of the optional vegetation. A different `buildTier` is a different
 *   cache key, hence a new build; the caller passes it through `useResourceTier`, which makes React
 *   keep showing the previous world until the new one is ready.
 * - `liveTier` is the tier in force right now. Normal maps follow it without a rebuild: a tier
 *   without them takes the maps off the materials, a tier with them puts them back.
 */
export function useWorldResources(buildTier: QualityTier, liveTier: QualityTier): WorldResources {
  const settings = QUALITY[buildTier];
  const gl = useThree((state) => state.gl);
  const files = useMemo(() => listTextureFiles(settings.normalMaps), [settings.normalMaps]);
  const anisotropy = Math.min(settings.anisotropy, gl.capabilities.getMaxAnisotropy());
  const { foliageScale } = settings;

  // Started before the textures suspend, so the model files download at the same time.
  const modelsLoad = loadModelSet(WORLD_MODEL_IDS, reportModelProgress);
  const textures = useTexture(files.map((file) => file.url));
  const models = use(modelsLoad);
  const build = acquireWorldBuild(
    worldBuildKey(
      files.map((file) => file.url),
      anisotropy,
      foliageScale,
    ),
    () => {
      const loaded: Partial<Record<TextureName, TextureMaps>> = {};
      files.forEach((file, index) => {
        const texture = textures[index];
        if (!texture) return;
        // Before the first upload: colour space, wrapping, filtering (once, not on every render).
        configureTexture(texture, file.role, anisotropy);
        const entry = loaded[file.name] ?? { color: texture };
        if (file.role === "color") entry.color = texture;
        else entry.normal = texture;
        loaded[file.name] = entry;
      });
      // The textures are in (useTexture resolved): the build is what is left to wait for.
      loadTracker.report("textures", 1);
      return { materials: createMaterialSet(loaded), textures: [...textures], models };
    },
    { ...BUILD_HOOKS, foliageScale },
  );
  // Always called (React requires `use` to be called again after it suspended); a finished build
  // has its status set, so this returns at once.
  const resources = use(build.promise);

  // Normal maps follow the tier in force: taken off for a tier without them, put back after.
  const takenOff = useRef(new WeakMap<object, Texture>());
  const wantsNormalMaps = QUALITY[liveTier].normalMaps;
  useEffect(() => {
    for (const material of allMaterials(resources.materials)) {
      if (!hasNormalMap(material)) continue;
      if (!wantsNormalMaps && material.normalMap) {
        takenOff.current.set(material, material.normalMap);
        material.normalMap = null;
        material.needsUpdate = true;
      } else if (wantsNormalMaps && !material.normalMap) {
        const saved = takenOff.current.get(material);
        if (!saved) continue;
        takenOff.current.delete(material);
        material.normalMap = saved;
        material.needsUpdate = true;
      }
    }
  }, [wantsNormalMaps, resources]);

  // Frees the build one tick after the last release (cancelled when it is retained again).
  useEffect(() => build.retain(), [build]);

  return {
    world: resources.world,
    materials: resources.materials,
    models: resources.models ?? NO_MODELS,
  };
}

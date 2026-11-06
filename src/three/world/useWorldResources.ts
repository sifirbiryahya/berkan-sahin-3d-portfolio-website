import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { use, useEffect, useMemo, useState } from "react";
import type { Group } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import type { TextureName } from "@/config/materials";

import { loadTracker } from "../core/loadTracker";
import { getProbe } from "../core/probe";
import {
  allMaterials,
  createMaterialSet,
  type MaterialSet,
  type TextureMaps,
} from "../materials/createMaterialSet";
import { configureTexture, listTextureFiles } from "../materials/textures";

import { acquireWorldBuild, worldBuildKey, type WorldBuildHooks } from "./worldBuildCache";

export interface WorldResources {
  world: Group;
  materials: MaterialSet;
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

/**
 * The single owner of the scene's GPU resources: textures, the shared material set and the built
 * world (all its geometries). It suspends while the textures load (drei's `useTexture`) and while
 * the world is built in small stages (`worldBuildCache`, so the main thread is handed back between
 * them), and frees everything on unmount.
 *
 * Disposal is deferred by one tick and cancelled when the component retains the build again:
 * React's StrictMode runs effect cleanups and re-runs the effects of the same instance on mount,
 * and the cached resources must survive that.
 *
 * Normal maps are loaded when the tier that is active at first mount uses them; a later drop to a
 * tier without them just removes the maps from the materials. The share of optional vegetation
 * (`foliageScale`) is decided the same way, once, at the first mount.
 */
export function useWorldResources(tier: QualityTier): WorldResources {
  const settings = QUALITY[tier];
  const gl = useThree((state) => state.gl);
  const [withNormals] = useState(settings.normalMaps);
  const files = useMemo(() => listTextureFiles(withNormals), [withNormals]);
  // Decided once, like the normal maps: a later tier change must not rebuild the world.
  const [foliageScale] = useState(settings.foliageScale);
  const [anisotropy] = useState(() =>
    Math.min(settings.anisotropy, gl.capabilities.getMaxAnisotropy()),
  );

  const textures = useTexture(files.map((file) => file.url));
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
      return { materials: createMaterialSet(loaded), textures: [...textures] };
    },
    { ...BUILD_HOOKS, foliageScale },
  );
  // Always called (React requires `use` to be called again after it suspended); a finished build
  // has its status set, so this returns at once.
  const resources = use(build.promise);

  // A tier without normal maps: drop them from the materials (the textures stay loaded).
  useEffect(() => {
    if (settings.normalMaps) return;
    for (const material of allMaterials(resources.materials)) {
      if ("normalMap" in material && material.normalMap) {
        material.normalMap = null;
        material.needsUpdate = true;
      }
    }
  }, [settings.normalMaps, resources]);

  // Frees the build one tick after the last release (cancelled when it is retained again).
  useEffect(() => build.retain(), [build]);

  return { world: resources.world, materials: resources.materials };
}

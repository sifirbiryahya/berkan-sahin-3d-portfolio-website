import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Group, Texture } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import type { TextureName } from "@/config/materials";

import { buildWorld } from "../builders/buildWorld";
import { disposeObject3D, type Disposable } from "../geometry/dispose";
import {
  allMaterials,
  createMaterialSet,
  disposeMaterialSet,
  type LoadedTextures,
  type MaterialSet,
  type TextureMaps,
} from "../materials/createMaterialSet";
import { configureTexture, listTextureFiles } from "../materials/textures";

export interface WorldResources {
  world: Group;
  materials: MaterialSet;
}

/**
 * The single owner of the scene's GPU resources: textures, the shared material set and the built
 * world (all its geometries). It suspends while the textures load (drei's `useTexture`), builds
 * everything once, and frees it on unmount.
 *
 * Disposal is deferred by one tick and cancelled when the component mounts again: React's
 * StrictMode runs effect cleanups and re-runs the effects of the same instance on mount, and the
 * memoised resources must survive that.
 *
 * Normal maps are loaded when the tier that is active at first mount uses them; a later drop to a
 * tier without them just removes the maps from the materials.
 */
export function useWorldResources(tier: QualityTier): WorldResources {
  const settings = QUALITY[tier];
  const gl = useThree((state) => state.gl);
  const [withNormals] = useState(settings.normalMaps);
  const files = useMemo(() => listTextureFiles(withNormals), [withNormals]);
  const maxAnisotropy = gl.capabilities.getMaxAnisotropy();
  const anisotropy = Math.min(settings.anisotropy, maxAnisotropy);

  const textures = useTexture(
    files.map((file) => file.url),
    (loaded) => {
      // Before the first upload: colour space, wrapping, filtering.
      const list: Texture[] = Array.isArray(loaded) ? loaded : [loaded];
      list.forEach((texture, index) => {
        const file = files[index];
        if (file) configureTexture(texture, file.role, anisotropy);
      });
    },
  );

  const resources = useMemo(() => {
    const loaded: Partial<Record<TextureName, TextureMaps>> = {};
    files.forEach((file, index) => {
      const texture = textures[index];
      if (!texture) return;
      const entry = loaded[file.name] ?? { color: texture };
      if (file.role === "color") entry.color = texture;
      else entry.normal = texture;
      loaded[file.name] = entry;
    });
    const materials = createMaterialSet(loaded as LoadedTextures);
    return { materials, world: buildWorld(materials), textures: [...textures] };
    // The textures array is stable for a given url list (drei caches it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);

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

  const pendingDispose = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(pendingDispose.current);
    return () => {
      pendingDispose.current = setTimeout(() => {
        const keep = new Set<Disposable>(allMaterials(resources.materials));
        disposeObject3D(resources.world, keep);
        disposeMaterialSet(resources.materials);
        for (const texture of resources.textures) texture.dispose();
      }, 0);
    };
  }, [resources]);

  return { world: resources.world, materials: resources.materials };
}

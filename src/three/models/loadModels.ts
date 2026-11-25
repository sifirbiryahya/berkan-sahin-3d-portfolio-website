import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { DEFAULT_QUALITY, type QualityTier } from "@/config/quality";
import { modelEntry, modelUrl } from "@/config/models";

import { acquireAtlasTextures, releaseAtlasTextures, type AtlasTextures } from "./atlasTextures";
import { createModelSet, modelFromScene, type ModelSet, type ModelSource } from "./modelSet";

/**
 * Loads the baked models with three's own `GLTFLoader` (no Draco, meshopt or KTX2: no WASM, so the
 * content security policy stays as it is; the files come from the same origin). A model that cannot
 * be loaded is left out of the set, one warning names them all, and the builders draw the
 * procedural version of those objects (docs/adr/0021).
 *
 * Atlas models (docs/adr/0022) also need the pictures of their group for the quality `tier`; the
 * `low` tier loads the lighter geometry and the smaller atlas. When a group's pictures fail, the
 * models of that group count as failed.
 *
 * `onProgress` gets the finished share, 0..1, after every file.
 */
export async function loadModels(
  ids: readonly string[],
  onProgress?: (fraction: number) => void,
  tier: QualityTier = DEFAULT_QUALITY,
): Promise<ModelSet> {
  const loader = new GLTFLoader();
  const sources = new Map<string, ModelSource>();
  const failed: string[] = [];
  let finished = 0;
  const done = () => {
    finished += 1;
    onProgress?.(finished / ids.length);
  };

  const groups = new Set<string>();
  for (const id of ids) {
    const group = modelEntry(id)?.atlas?.group;
    if (group) groups.add(group);
  }
  const atlases = new Map<string, AtlasTextures>();
  const atlasLoads = [...groups].map(async (group) => {
    const textures = await acquireAtlasTextures(group, tier);
    if (textures) atlases.set(group, textures);
  });

  await Promise.all([
    ...atlasLoads,
    ...ids.map(async (id) => {
      const entry = modelEntry(id);
      try {
        if (!entry) throw new Error("not in the manifest");
        const gltf = await loader.loadAsync(modelUrl(entry, tier));
        sources.set(id, modelFromScene(gltf.scene));
      } catch {
        failed.push(id);
      } finally {
        done();
      }
    }),
  ]);

  // A textured model is useless without its group's pictures.
  for (const id of [...sources.keys()]) {
    const group = modelEntry(id)?.atlas?.group;
    if (group && !atlases.has(group)) {
      sources.delete(id);
      failed.push(id);
    }
  }
  // Pictures nobody uses go back at once.
  for (const [group, textures] of atlases) {
    const used = [...sources.keys()].some((id) => modelEntry(id)?.atlas?.group === group);
    if (!used) {
      releaseAtlasTextures(textures);
      atlases.delete(group);
    }
  }

  if (ids.length === 0) onProgress?.(1);
  if (failed.length > 0) {
    console.warn(
      `Models could not be loaded (${failed.sort().join(", ")}): the procedural versions are drawn.`,
    );
  }
  return createModelSet(sources, atlases);
}

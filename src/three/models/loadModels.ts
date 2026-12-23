import { LoadingManager } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { DEFAULT_QUALITY, type QualityTier } from "@/config/quality";
import { modelEntry, modelUrl } from "@/config/models";

import {
  acquireAtlasTextures,
  forgetPendingAtlas,
  releaseAtlasTextures,
  type AtlasTextures,
} from "./atlasTextures";
import { createModelSet, modelFromScene, type ModelSet, type ModelSource } from "./modelSet";
import { watchForStall } from "./stallWatch";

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
 * A download that hangs counts as failed too: when nothing at all has arrived for a while
 * (`watchForStall`) the load ends with what it has. Otherwise one stuck request would keep every
 * district empty for the whole visit. What hangs is cancelled and forgotten: three joins a new
 * request to one that is still open, so the next load would wait for the same dead one.
 *
 * `onProgress` gets the finished share, 0..1, after every file.
 */
export async function loadModels(
  ids: readonly string[],
  onProgress?: (fraction: number) => void,
  tier: QualityTier = DEFAULT_QUALITY,
): Promise<ModelSet> {
  // A manager of its own, so a stall cancels these downloads and no others.
  const manager = new LoadingManager();
  const loader = new GLTFLoader(manager);
  const sources = new Map<string, ModelSource>();
  const watch = watchForStall();
  /** The load is over: what arrives from now on is not used any more. */
  let closed = false;
  let finished = 0;
  const done = () => {
    if (closed) return;
    watch.touch();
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
    const textures = await acquireAtlasTextures(group, tier, undefined, watch.touch);
    watch.touch();
    if (!textures) return;
    if (closed) releaseAtlasTextures(textures);
    else atlases.set(group, textures);
  });

  const everything = Promise.all([
    ...atlasLoads,
    ...ids.map(async (id) => {
      const entry = modelEntry(id);
      try {
        if (!entry) throw new Error("not in the manifest");
        const gltf = await loader.loadAsync(modelUrl(entry, tier), watch.touch);
        if (!closed) sources.set(id, modelFromScene(gltf.scene));
      } catch {
        // Left out of the set: named in the warning below.
      } finally {
        done();
      }
    }),
  ]);
  await Promise.race([everything, watch.stalled]);
  closed = true;
  watch.stop();
  if (finished < ids.length) manager.abort();
  for (const group of groups) forgetPendingAtlas(group, tier);

  // A textured model is useless without its group's pictures.
  for (const id of [...sources.keys()]) {
    const group = modelEntry(id)?.atlas?.group;
    if (group && !atlases.has(group)) sources.delete(id);
  }
  const failed = ids.filter((id) => !sources.has(id));
  // Pictures nobody uses go back at once.
  for (const [group, textures] of atlases) {
    const used = [...sources.keys()].some((id) => modelEntry(id)?.atlas?.group === group);
    if (!used) {
      releaseAtlasTextures(textures);
      atlases.delete(group);
    }
  }

  // Nothing to load, or a stall: the loading percentage must not wait for what never came.
  if (finished < ids.length || ids.length === 0) onProgress?.(1);
  if (failed.length > 0) {
    console.warn(
      `Models could not be loaded (${[...failed].sort().join(", ")}): the procedural versions are drawn.`,
    );
  }
  return createModelSet(sources, atlases);
}

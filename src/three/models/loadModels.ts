import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { modelEntry, modelUrl } from "@/config/models";

import { createModelSet, modelFromScene, type ModelSet, type ModelSource } from "./modelSet";

/**
 * Loads the baked models with three's own `GLTFLoader` (no Draco, meshopt or KTX2: no WASM, so the
 * content security policy stays as it is; the files come from the same origin). A model that cannot
 * be loaded is left out of the set, one warning names them all, and the builders draw the
 * procedural version of those objects (docs/adr/0021).
 *
 * `onProgress` gets the finished share, 0..1, after every file.
 */
export async function loadModels(
  ids: readonly string[],
  onProgress?: (fraction: number) => void,
): Promise<ModelSet> {
  const loader = new GLTFLoader();
  const sources = new Map<string, ModelSource>();
  const failed: string[] = [];
  let finished = 0;
  const done = () => {
    finished += 1;
    onProgress?.(finished / ids.length);
  };

  await Promise.all(
    ids.map(async (id) => {
      const entry = modelEntry(id);
      try {
        if (!entry) throw new Error("not in the manifest");
        const gltf = await loader.loadAsync(modelUrl(entry));
        sources.set(id, modelFromScene(gltf.scene));
      } catch {
        failed.push(id);
      } finally {
        done();
      }
    }),
  );
  if (ids.length === 0) onProgress?.(1);
  if (failed.length > 0) {
    console.warn(
      `Models could not be loaded (${failed.sort().join(", ")}): the procedural versions are drawn.`,
    );
  }
  return createModelSet(sources);
}

import { readFileSync } from "node:fs";
import path from "node:path";

import { Texture } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { MODEL_MANIFEST, modelUrl } from "@/config/models";
import { DEFAULT_QUALITY, QUALITY, type QualityTier } from "@/config/quality";

import type { AtlasTextures } from "./atlasTextures";

import { createModelSet, modelFromScene, type ModelSet, type ModelSource } from "./modelSet";

const PUBLIC_DIR = path.join(process.cwd(), "public");

/** Parses one baked GLB from disk, the way the browser loader would. */
async function parseFromDisk(url: string): Promise<ModelSource> {
  const bytes = readFileSync(path.join(PUBLIC_DIR, url));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().parseAsync(buffer, "");
  return modelFromScene(gltf.scene);
}

/**
 * Stand-in pictures for an atlas group: Node cannot decode WebP, and the tests of the geometry and the
 * merging only need a material with textures in the right slots (`normal` as on the tier).
 */
function placeholderAtlas(group: string, tier: QualityTier, withNormal: boolean): AtlasTextures {
  return {
    group,
    tier,
    color: new Texture(),
    normal: withNormal ? new Texture() : null,
    orm: new Texture(),
  };
}

/**
 * The baked models read from `public/models` in Node (tests of the builders and the budgets use the
 * real files, not stand-ins). Without ids it loads every model of the manifest. Atlas models load
 * the file of the `tier` (the `.low` variant on `low`) and get stand-in pictures for their groups.
 */
export async function loadModelSetFromDisk(
  ids?: readonly string[],
  tier: QualityTier = DEFAULT_QUALITY,
): Promise<ModelSet> {
  const entries = MODEL_MANIFEST.filter((entry) => ids === undefined || ids.includes(entry.id));
  const sources = new Map<string, ModelSource>();
  const atlases = new Map<string, AtlasTextures>();
  for (const entry of entries) {
    sources.set(entry.id, await parseFromDisk(modelUrl(entry, tier)));
    if (entry.atlas && !atlases.has(entry.atlas.group)) {
      atlases.set(
        entry.atlas.group,
        placeholderAtlas(entry.atlas.group, tier, QUALITY[tier].normalMaps),
      );
    }
  }
  return createModelSet(sources, atlases);
}

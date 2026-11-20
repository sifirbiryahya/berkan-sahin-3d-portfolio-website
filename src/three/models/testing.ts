import { readFileSync } from "node:fs";
import path from "node:path";

import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { MODEL_MANIFEST, modelUrl } from "@/config/models";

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
 * The baked models read from `public/models` in Node (tests of the builders and the budgets use the
 * real files, not stand-ins). Without ids it loads every model of the manifest.
 */
export async function loadModelSetFromDisk(ids?: readonly string[]): Promise<ModelSet> {
  const entries = MODEL_MANIFEST.filter((entry) => ids === undefined || ids.includes(entry.id));
  const sources = new Map<string, ModelSource>();
  for (const entry of entries) sources.set(entry.id, await parseFromDisk(modelUrl(entry)));
  return createModelSet(sources);
}

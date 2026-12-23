import type { Matrix4 } from "three";

import { MeshBatch } from "@/three/geometry/batch";
import type { ModelSet } from "@/three/models/modelSet";

import { addAtlasModel, atlasModelReady } from "../atlasModels";
import { addModel } from "../parts/districtModels";

/** The batches a part of the fun fair goes into, by what it is drawn with. */
export interface ModelBatches {
  /** Plain vertex colours. */
  flat: MeshBatch;
  /** Shiny steel, chrome and brass (drawn by code: no model is on it). */
  metal: MeshBatch;
  /** The colour atlas of the group `fair` (docs/adr/0024). */
  atlas: MeshBatch;
}

export function createModelBatches(): ModelBatches {
  return { flat: new MeshBatch(), metal: new MeshBatch(), atlas: new MeshBatch() };
}

/**
 * Can the model be drawn: is it loaded and, when it has a picture, its group's pictures too? The
 * builders draw their stand-in when it cannot. A type guard, so the caller can use the set.
 */
export function fairModelReady(models: ModelSet | undefined, id: string): models is ModelSet {
  if (!models?.has(id)) return false;
  return models.atlasGroupOf(id) === undefined || atlasModelReady(models, id);
}

/**
 * Adds a model of the fun fair to the batch it belongs in, moved by `matrix`. Returns false, and
 * adds nothing, when it cannot be drawn (the caller draws its stand-in).
 */
export function addFairModel(
  batches: ModelBatches,
  models: ModelSet | undefined,
  id: string,
  matrix: Matrix4,
): boolean {
  if (!fairModelReady(models, id)) return false;
  if (models.atlasGroupOf(id) !== undefined) {
    addAtlasModel(batches.atlas, models, id, matrix);
    return true;
  }
  addModel(batches.flat, models, id, matrix);
  return true;
}

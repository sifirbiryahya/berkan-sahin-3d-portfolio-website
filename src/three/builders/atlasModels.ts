import type { Matrix4 } from "three";

import type { MeshBatch } from "@/three/geometry/batch";
import type { ModelSet } from "@/three/models/modelSet";

/**
 * Is an atlas model (docs/adr/0022) loaded together with the material of its group? When it is not
 * (it failed to load, or the caller has no models, as the tests without them), the builders draw the
 * procedural stand-in. A type guard, so the caller can use the set.
 */
export function atlasModelReady(models: ModelSet | undefined, id: string): models is ModelSet {
  if (!models?.has(id)) return false;
  const group = models.atlasGroupOf(id);
  return group !== undefined && models.atlasMaterial(group) !== undefined;
}

/** Adds a fresh geometry of an atlas model to the batch of its group, moved by `matrix`. */
export function addAtlasModel(
  batch: MeshBatch,
  models: ModelSet,
  id: string,
  matrix: Matrix4,
): void {
  batch.add(models.geometryOf(id), matrix);
}

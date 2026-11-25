import { Mesh, type Group, type Material } from "three";

import { MeshBatch, type ShadowFlags } from "@/three/geometry/batch";
import { mergeOrThrow } from "@/three/geometry/merge";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

/**
 * The batches the park is merged into, one per material (one draw call each; docs/adr/0019, 12C
 * addendum): the steps of the build only add parts to them and `mergeSteps` makes the meshes. A
 * batch holds plain geometry in memory (nothing on the graphics card), so an aborted build frees
 * it by dropping the batches.
 */
export interface ParkBatches {
  /** Plain vertex colours: paths, pads, paint, the lamps, the bins. */
  flat: MeshBatch;
  /** Timber with its texture: wooden parts, pad borders, benches, trunks. */
  timber: MeshBatch;
  /** Tree crowns: smooth closed masses. */
  canopy: MeshBatch;
}

export function createParkBatches(): ParkBatches {
  return { flat: new MeshBatch(), timber: new MeshBatch(), canopy: new MeshBatch() };
}

const SOLID: ShadowFlags = { cast: true, receive: true };

/**
 * A moving part (a swing seat, the seesaw plank) as a mesh of its own: it casts no shadow, because
 * the shadow map is drawn once and would freeze it mid-swing.
 */
export function movingMesh(
  name: string,
  parts: Parameters<typeof mergeOrThrow>[0],
  mats: MaterialSet,
  material: Material = mats.flat,
): Mesh {
  const mesh = new Mesh(mergeOrThrow(parts, name), material);
  mesh.name = name;
  mesh.castShadow = false;
  // Receiving is safe (the map is static): a seat in a tree's shade is not lit as in the sun.
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The merging of the batches into the park's meshes, in steps. The steps add the meshes to
 * `group`, which the caller adds to the scene once they have all run.
 */
export function mergeSteps(batches: ParkBatches, mats: MaterialSet, group: Group): (() => void)[] {
  const merge = (batch: MeshBatch, name: string, material: Material) => {
    if (!batch.isEmpty) group.add(batch.toMesh(name, material, SOLID));
  };
  return [
    () => merge(batches.flat, "park:flat", mats.flat),
    () => {
      merge(batches.timber, "park:timber", mats.timber);
      merge(batches.canopy, "park:canopy", mats.canopy);
    },
  ];
}

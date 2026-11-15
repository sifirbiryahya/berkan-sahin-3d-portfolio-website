import type { Group, Material } from "three";

import { PIER_NAMES } from "@/config/pier";

import { MeshBatch, type ShadowFlags } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

/**
 * The batches the pier is merged into, one per material (one draw call each; docs/adr/0019, 12E):
 * the steps of the build only add parts to them and `mergeSteps` makes the meshes. A batch holds
 * plain geometry in memory (nothing on the graphics card), so an aborted build frees it by dropping
 * the batches.
 */
export interface PierBatches {
  /** The deck's planks (textured). */
  planks: MeshBatch;
  /** Timber with its texture: piles, beams, rail posts, lamp poles, benches, bollards. */
  timber: MeshBatch;
  /** Plain vertex colours: the rope, the lamps' caps, the lifebuoy. */
  flat: MeshBatch;
  /** The lamps' glowing heads (they shine at night like the square's lanterns). */
  glass: MeshBatch;
}

export function createPierBatches(): PierBatches {
  return {
    planks: new MeshBatch(),
    timber: new MeshBatch(),
    flat: new MeshBatch(),
    glass: new MeshBatch(),
  };
}

const SOLID: ShadowFlags = { cast: true, receive: true };
const CASTS: ShadowFlags = { cast: true };

/**
 * The merging of the batches into the pier's meshes, in steps. The steps add the meshes to
 * `group`, which the caller adds to the scene once they have all run.
 */
export function mergeSteps(batches: PierBatches, mats: MaterialSet, group: Group): (() => void)[] {
  const merge = (batch: MeshBatch, name: string, material: Material, shadows: ShadowFlags) => {
    if (!batch.isEmpty) group.add(batch.toMesh(name, material, shadows));
  };
  return [
    () => {
      merge(batches.planks, PIER_NAMES.planks, mats.planks, SOLID);
      merge(batches.timber, PIER_NAMES.timber, mats.timber, SOLID);
    },
    () => {
      merge(batches.flat, PIER_NAMES.flat, mats.flat, CASTS);
      merge(batches.glass, PIER_NAMES.glass, mats.glass, {});
    },
  ];
}

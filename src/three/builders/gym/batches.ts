import type { Group, Material, Matrix4, BufferGeometry } from "three";

import { MeshBatch, type ShadowFlags } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ParkItem } from "@/config/park/equipment";
import { instanceMatrix } from "@/three/geometry/instantiate";

/**
 * The batches the gym is merged into, one per material (one draw call each; docs/adr/0019, 12D): the
 * steps of the build only add parts to them and `mergeSteps` makes the meshes. A batch holds plain
 * geometry in memory (nothing on the graphics card), so an aborted build frees it by dropping the
 * batches.
 */
export interface GymBatches {
  /** Plain vertex colours: the rubber, the paint, the cushions, the plates, the tower's walls. */
  flat: MeshBatch;
  /** Timber with its texture: the benches' boards, the tower's deck, the palm trunks. */
  timber: MeshBatch;
  /** The palms' fronds: faceted, flat shaded. */
  foliage: MeshBatch;
  /** The glowing bulbs of the gate sign and the lifeguard tower's windows (they shine at night). */
  glass: MeshBatch;
}

export function createGymBatches(): GymBatches {
  return {
    flat: new MeshBatch(),
    timber: new MeshBatch(),
    foliage: new MeshBatch(),
    glass: new MeshBatch(),
  };
}

const SOLID: ShadowFlags = { cast: true, receive: true };

/**
 * The merging of the batches into the gym's meshes, in steps. The steps add the meshes to
 * `group`, which the caller adds to the scene once they have all run.
 */
export function mergeSteps(batches: GymBatches, mats: MaterialSet, group: Group): (() => void)[] {
  const merge = (batch: MeshBatch, name: string, material: Material) => {
    if (!batch.isEmpty) group.add(batch.toMesh(name, material, SOLID));
  };
  return [
    () => merge(batches.flat, "gym:flat", mats.flat),
    () => {
      merge(batches.timber, "gym:timber", mats.timber);
      merge(batches.foliage, "gym:foliage", mats.foliage);
      merge(batches.glass, "gym:glass", mats.glass);
    },
  ];
}

/** The matrix that puts an item's own frame into the world. */
export function itemMatrix(item: ParkItem): Matrix4 {
  return instanceMatrix({ x: item.at.x, y: 0, z: item.at.z }, item.yawDeg);
}

/** Where the parts of one item go: painted (flat) or timber, placed in the world by the item's frame. */
export interface ItemSink {
  paint: (part: BufferGeometry) => void;
  wood: (part: BufferGeometry) => void;
}

export function itemSink(batches: GymBatches, item: ParkItem): ItemSink {
  const matrix = itemMatrix(item);
  return {
    paint: (part) => batches.flat.add(part, matrix),
    wood: (part) => batches.timber.add(part, matrix),
  };
}

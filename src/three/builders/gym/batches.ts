import type { Group, Material, Matrix4, BufferGeometry } from "three";

import { MeshBatch, type ShadowFlags } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelMaterial } from "@/config/models";
import { GYM_FINE_SEEN_WITHIN_M, GYM_PART_SEEN_WITHIN_M } from "@/config/gym/stations";
import type { ParkItem } from "@/config/park/equipment";
import { instanceMatrix } from "@/three/geometry/instantiate";

import { DISTRICT_DETAIL_FLAG } from "../contract";

/**
 * The batches the gym is merged into, one per material (one draw call each; docs/adr/0019, 12D; 15E' added metal and the mirror): the
 * steps of the build only add parts to them and `mergeSteps` makes the meshes. A batch holds plain
 * geometry in memory (nothing on the graphics card), so an aborted build frees it by dropping the
 * batches.
 */
export interface GymBatches {
  /** Plain vertex colours: the rubber, the paint, the cushions, the plates, the tower's walls. */
  flat: MeshBatch;
  /** Timber with its texture: the benches' boards, the tower's deck, the palm trunks. */
  timber: MeshBatch;
  /** Chrome and brushed steel: bars, handles, pulleys, cables, hooks (metallic, lit by the environment). */
  metal: MeshBatch;
  /** The mirror panel: a polished metal that reflects the sky. */
  mirror: MeshBatch;
  /** The palms' fronds: faceted, flat shaded. */
  foliage: MeshBatch;
  /** The glowing bulbs of the gate sign and the lifeguard tower's windows (they shine at night). */
  glass: MeshBatch;
  /** The painted and the metal parts of the low machines and small gear: left out from far off. */
  flatFine: MeshBatch;
  metalFine: MeshBatch;
}

export function createGymBatches(): GymBatches {
  return {
    flat: new MeshBatch(),
    timber: new MeshBatch(),
    metal: new MeshBatch(),
    mirror: new MeshBatch(),
    foliage: new MeshBatch(),
    glass: new MeshBatch(),
    flatFine: new MeshBatch(),
    metalFine: new MeshBatch(),
  };
}

/**
 * The same batches with the painted and metal parts going to the fine meshes: what is added to it is
 * low or small enough to be left out from far off.
 */
export function fineBatches(batches: GymBatches): GymBatches {
  return { ...batches, flat: batches.flatFine, metal: batches.metalFine };
}

/**
 * The gym batch a model of the given material joins (its body, or the palm's crown): the gym has a
 * mesh for each of these.
 */
export function batchOfMaterial(batches: GymBatches, material: ModelMaterial): MeshBatch {
  switch (material) {
    case "foliage":
      return batches.foliage;
    case "flat":
      return batches.flat;
    case "timber":
      return batches.timber;
    default:
      throw new Error(`The gym has no mesh for the "${material}" material`);
  }
}

const SOLID: ShadowFlags = { cast: true, receive: true };

/**
 * The mirror's glass. From far off (the fun fair, the square) it is not drawn: the panel behind it is
 * closed and stands there, and the closed panel throws the shadow too.
 */
function addMirror(batch: MeshBatch, material: Material, group: Group): void {
  if (batch.isEmpty) return;
  const mesh = batch.toMesh("gym:mirror", material, { receive: true });
  mesh.userData[DISTRICT_DETAIL_FLAG] = GYM_PART_SEEN_WITHIN_M;
  group.add(mesh);
}

/** The fine meshes look like the others near at hand; the visibility of the districts hides them from far. */
function addFine(batch: MeshBatch, name: string, material: Material, group: Group): void {
  if (batch.isEmpty) return;
  const mesh = batch.toMesh(name, material, SOLID);
  mesh.userData[DISTRICT_DETAIL_FLAG] = GYM_FINE_SEEN_WITHIN_M;
  group.add(mesh);
}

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
      merge(batches.metal, "gym:metal", mats.metal);
      addMirror(batches.mirror, mats.mirror, group);
      merge(batches.foliage, "gym:foliage", mats.foliage);
      merge(batches.glass, "gym:glass", mats.glass);
    },
    () => {
      addFine(batches.flatFine, "gym:flat-fine", mats.flat, group);
      addFine(batches.metalFine, "gym:metal-fine", mats.metal, group);
    },
  ];
}

/** The matrix that puts an item's own frame into the world, `lift` metres over the ground (gear that stands on the rubber floor). */
export function itemMatrix(item: ParkItem, lift = 0): Matrix4 {
  return instanceMatrix({ x: item.at.x, y: lift, z: item.at.z }, item.yawDeg);
}

/**
 * Where the parts of one item go, placed in the world by the item's frame: painted (flat: paint,
 * rubber), timber, metal (chrome and steel) or the mirror.
 */
export interface ItemSink {
  paint: (part: BufferGeometry) => void;
  wood: (part: BufferGeometry) => void;
  metal: (part: BufferGeometry) => void;
  mirror: (part: BufferGeometry) => void;
  /** Glowing bulbs (the glass batch: they shine at night). */
  glass: (part: BufferGeometry) => void;
}

export function itemSink(batches: GymBatches, item: ParkItem, lift = 0): ItemSink {
  const matrix = itemMatrix(item, lift);
  return {
    paint: (part) => batches.flat.add(part, matrix),
    wood: (part) => batches.timber.add(part, matrix),
    metal: (part) => batches.metal.add(part, matrix),
    mirror: (part) => batches.mirror.add(part, matrix),
    glass: (part) => batches.glass.add(part, matrix),
  };
}

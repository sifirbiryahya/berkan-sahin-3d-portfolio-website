import type { Group, Material } from "three";

import { GARDEN_MODELS_SEEN_WITHIN_M } from "@/config/farDetail";
import { DISTRICT_MODELS } from "@/config/models";

import { MeshBatch, type ShadowFlags } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { DISTRICT_DETAIL_FLAG } from "../contract";

/**
 * The batches the botanical garden is merged into, one per material (one draw call each; docs/adr/
 * 0019, 12B addendum; stage 15E' added the atlas of the Poly Haven models): the steps of the build only add parts to them and `mergeSteps` makes the
 * meshes. A batch holds plain geometry in memory (nothing on the graphics card), so an aborted build
 * frees it by dropping the batches.
 */
export interface GardenBatches {
  /** Flower heads: both sides drawn. */
  petals: MeshBatch;
  /** Stems and leaves: both sides drawn. */
  leaves: MeshBatch;
  /** Shrubs: smooth closed masses (the hydrangeas, the hedge blocks). */
  canopy: MeshBatch;
  /** Plain vertex colours: paths, water, soil, painted parts. */
  flat: MeshBatch;
  /** Stone with its texture: kerbs, edges, rocks. */
  stone: MeshBatch;
  /** Timber with its texture: the bridge, the pergola, the deck, the table, the tool wall. */
  timber: MeshBatch;
  /** The textured Poly Haven models (fire pit, benches, planters, tools), drawn with the atlas of the group `garden`. */
  atlas: MeshBatch;
  /** The fire pit's embers and the lamp heads: warm glass (unlit, so they shine at night and bloom on the high tier). */
  glass: MeshBatch;
}

export function createGardenBatches(): GardenBatches {
  return {
    petals: new MeshBatch(),
    leaves: new MeshBatch(),
    canopy: new MeshBatch(),
    flat: new MeshBatch(),
    stone: new MeshBatch(),
    timber: new MeshBatch(),
    atlas: new MeshBatch(),
    glass: new MeshBatch(),
  };
}

const SOLID: ShadowFlags = { cast: true, receive: true };
const SOFT: ShadowFlags = { receive: true };
/** The embers shine by themselves: no shadow of theirs, none on them. */
const GLOWING: ShadowFlags = {};

/**
 * The merging of the batches into the garden's meshes, in steps (the merge is the one expensive
 * part: the two big batches, the leaves and the petals, each take a step of their own). The steps
 * add the meshes to `group`, which the caller adds to the scene once they have all run.
 */
export function mergeSteps(
  batches: GardenBatches,
  mats: MaterialSet,
  group: Group,
  models?: ModelSet,
  foliageScale = 1,
): (() => void)[] {
  const merge = (batch: MeshBatch, name: string, material: Material, shadows: ShadowFlags) => {
    if (batch.isEmpty) return;
    const mesh = batch.toMesh(name, material, shadows);
    // The flowers and their leaves are fine detail that casts no shadow: hidden from further away.
    if (shadows === SOFT) mesh.userData[DISTRICT_DETAIL_FLAG] = true;
    group.add(mesh);
    return mesh;
  };
  return [
    () => {
      merge(batches.flat, "garden:flat", mats.flat, SOLID);
      merge(batches.stone, "garden:stone", mats.stone, SOLID);
    },
    () => {
      merge(batches.timber, "garden:timber", mats.timber, SOLID);
      merge(batches.glass, "garden:glass", mats.glass, GLOWING);
      merge(batches.canopy, "garden:canopy", mats.canopy, SOLID);
      // The atlas material belongs to the model set (it frees it); the mesh is only made when the set has it.
      const atlas = models?.atlasMaterial(DISTRICT_MODELS.garden.atlasGroup);
      if (!atlas) return;
      // Small things, a few pixels from the far districts: phones (no shadows) hide them sooner.
      const light = foliageScale < 1;
      const mesh = merge(batches.atlas, "garden:atlas", atlas, light ? SOFT : SOLID);
      if (mesh && light) mesh.userData[DISTRICT_DETAIL_FLAG] = GARDEN_MODELS_SEEN_WITHIN_M;
    },
    () => merge(batches.leaves, "garden:leaves", mats.leaf, SOFT),
    () => merge(batches.petals, "garden:petals", mats.petal, SOFT),
  ];
}

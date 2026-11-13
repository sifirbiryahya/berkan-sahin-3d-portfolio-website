import { Group } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { RIM_ROSES } from "@/config/garden";

import { MeshBatch } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { roseBushParts } from "./rose";

/**
 * A free-standing rose bush (meshes "foliage" and "blossoms"): the rim of the square has these,
 * instanced. The roses are white in the mesh and tinted per instance (`RIM_ROSES.tints`).
 */
export function createRoseBush(mats: MaterialSet): Group {
  const { scale, stems, seed } = RIM_ROSES.prototype;
  const { leaves, blossoms } = roseBushParts(seed, BUILDER_COLORS.white, "square", scale, stems);
  const foliage = new MeshBatch();
  for (const part of leaves) foliage.add(part);
  const flowers = new MeshBatch();
  for (const part of blossoms) flowers.add(part);
  const group = new Group();
  group.name = "rose-bush";
  group.add(
    foliage.toMesh("foliage", mats.foliage, { receive: true }),
    flowers.toMesh("blossoms", mats.petal),
  );
  return group;
}

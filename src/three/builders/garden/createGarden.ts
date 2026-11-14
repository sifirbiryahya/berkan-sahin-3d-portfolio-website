import { Group } from "three";

import type { MaterialSet } from "@/three/materials/createMaterialSet";

import type { DistrictContent } from "../districtContent";
import { archSteps } from "./arch";
import { createGardenBatches, mergeSteps } from "./batches";
import { addBenches } from "./benches";
import { bedSteps } from "./beds";
import { pathSteps } from "./paths";
import { addPergola } from "./pergola";
import { roseGardenSteps } from "./roseGarden";
import { waterSteps } from "./water";

/**
 * The botanical garden's build in small steps (docs/adr/0019, 12B addendum): paths and kerbs; the
 * pond, the stream and the bridge; the pergola and the benches; the rose arch; the rose garden (two
 * steps a bed); the flower beds (planning, ground, clumps in chunks); the merging into meshes.
 * `foliageScale` thins the clumps of the beds and the bushes of the rose garden on the low tier;
 * the paths, the water, the bridge and the benches are always built whole. Everything is in world
 * coordinates, so the group stays at the origin. Each step adds parts to the garden's batches or
 * merges one into a mesh, and is short; `finish` returns the group the last steps filled.
 */
export function createGardenBuild(mats: MaterialSet, foliageScale = 1): DistrictContent {
  return gardenBuild(mats, foliageScale).content;
}

function gardenBuild(
  mats: MaterialSet,
  foliageScale: number,
): { content: DistrictContent; group: Group } {
  const batches = createGardenBatches();
  const group = new Group();
  group.name = "garden";
  const content: DistrictContent = {
    steps: [
      ...pathSteps(batches),
      ...waterSteps(batches),
      () => {
        addPergola(batches);
        addBenches(batches);
      },
      ...archSteps(batches),
      ...roseGardenSteps(batches, foliageScale),
      ...bedSteps(batches, foliageScale),
      ...mergeSteps(batches, mats, group),
    ],
    finish: () => group,
  };
  return { content, group };
}

/** The whole garden at once (tests, budgets). */
export function createGarden(mats: MaterialSet, foliageScale = 1): Group {
  const { content, group } = gardenBuild(mats, foliageScale);
  for (const step of content.steps) step();
  return group;
}

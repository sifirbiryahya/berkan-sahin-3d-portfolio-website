import { Group } from "three";

import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import type { DistrictContent } from "../districtContent";
import { createLightPools } from "../parts/lightPools";
import { archSteps } from "./arch";
import { createGardenBatches, mergeSteps } from "./batches";
import { addBenches } from "./benches";
import { bedSteps } from "./beds";
import { addDeck, addFirePit, addPicnicTable, addPlanters, addToolCorner } from "./camp";
import { addLamps } from "./lamps";
import { pathSteps } from "./paths";
import { addConifers, addGrass, addTopiaries } from "./plants";
import { addPergola } from "./pergola";
import { roseGardenSteps } from "./roseGarden";
import { waterSteps } from "./water";

/**
 * The botanical garden's build in small steps (docs/adr/0019, 12B addendum): paths and kerbs; the
 * pond, the stream and the bridge; the pergola and the benches; the fire-pit corner (deck, pit,
 * table, planters), the tool corner and the lamp posts; the rose arch; the rose garden (two steps a bed); the
 * flower beds (planning, ground, clumps in chunks); the conifers, the boxwood and the ornamental
 * grass; the merging into meshes. `foliageScale` thins the clumps of the beds, the bushes of the
 * rose garden and the grass on the low tier; the paths, the water, the bridge, the benches, the
 * camps, the conifers and the boxwood are always built whole. With `models` (stage 15E') the fire
 * pit, the benches, the planters and the tools are Poly Haven models in one mesh (`garden:atlas`);
 * without them stand-ins of the same size are drawn. Everything is in world
 * coordinates, so the group stays at the origin. Each step adds parts to the garden's batches or
 * merges one into a mesh, and is short; `finish` returns the group the last steps filled.
 */
export function createGardenBuild(
  mats: MaterialSet,
  foliageScale = 1,
  models?: ModelSet,
): DistrictContent {
  return gardenBuild(mats, foliageScale, models).content;
}

function gardenBuild(
  mats: MaterialSet,
  foliageScale: number,
  models?: ModelSet,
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
        addBenches(batches, models);
      },
      () => {
        addDeck(batches);
        addFirePit(batches, models);
        addPicnicTable(batches);
      },
      () => {
        addPlanters(batches, models);
        addToolCorner(batches, models);
        addLamps(batches);
      },
      ...archSteps(batches),
      ...roseGardenSteps(batches, foliageScale),
      ...bedSteps(batches, foliageScale),
      () => {
        addConifers(batches, models);
        addTopiaries(batches);
        addGrass(batches, foliageScale);
      },
      ...mergeSteps(batches, mats, group, models, foliageScale),
      () => {
        const pools = createLightPools("garden", mats, foliageScale);
        if (pools) group.add(pools);
      },
    ],
    finish: () => group,
  };
  return { content, group };
}

/** The whole garden at once (tests, budgets). */
export function createGarden(mats: MaterialSet, foliageScale = 1, models?: ModelSet): Group {
  const { content, group } = gardenBuild(mats, foliageScale, models);
  for (const step of content.steps) step();
  return group;
}

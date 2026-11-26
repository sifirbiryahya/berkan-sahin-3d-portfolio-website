import { Group } from "three";

import { PIER_NAMES } from "@/config/pier";

import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import type { DistrictContent } from "../districtContent";
import { createLightPools } from "../parts/lightPools";
import { createPierBatches, mergeSteps } from "./batches";
import { addPlanks, addRail, addStructure } from "./deck";
import { addBenches, addBollards, addCargo, addLamps, addLifebuoy } from "./dressing";

/**
 * The walkable pier's build in small steps (docs/adr/0019, 12E): the planks, the beams and piles
 * under them, the rope rail, the lamp posts, the benches, the bollards and the lifebuoy, and the
 * merging into four meshes (`pier:planks`, `pier:timber`, `pier:flat`, `pier:glass`: four draw
 * calls) and `pier:light-pools` (the night light pools under the lamps, one instanced mesh, hidden by day:
 * a fifth call at night). `foliageScale` below 1 (the low tier) leaves out the rope rail, the lifebuoy and half
 * of the lamps; the deck, the benches and the bollards are always built whole. Everything is in
 * world coordinates, so the group stays at the origin. The boat is not part of it: it is driven
 * by `BoatDriver` and lives apart from the district, which is hidden when the camera is far away.
 */
export function createPierBuild(
  mats: MaterialSet,
  foliageScale = 1,
  models?: ModelSet,
): DistrictContent {
  const batches = createPierBatches();
  const group = new Group();
  group.name = PIER_NAMES.group;
  return {
    steps: [
      () => addPlanks(batches),
      () => addStructure(batches),
      () => addRail(batches, foliageScale),
      () => {
        addLamps(batches, foliageScale, models);
        addLifebuoy(batches, foliageScale);
      },
      () => {
        addBenches(batches, models);
        addBollards(batches);
        addCargo(batches, models);
      },
      ...mergeSteps(batches, mats, group),
      () => {
        const pools = createLightPools("pier", mats, foliageScale);
        if (pools) group.add(pools);
      },
    ],
    finish: () => group,
  };
}

/** The whole pier at once (tests, budgets). */
export function createWalkablePier(mats: MaterialSet, foliageScale = 1, models?: ModelSet): Group {
  const content = createPierBuild(mats, foliageScale, models);
  for (const step of content.steps) step();
  return content.finish() as Group;
}

import { Group } from "three";

import { PARK_NAMES } from "@/config/park";

import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import type { DistrictContent } from "../districtContent";
import { createParkBatches, mergeSteps } from "./batches";
import { addBenches, addFurniture, addTrees } from "./decor";
import {
  addMonkeyBars,
  addSeesawAndSandbox,
  addSlideAndTower,
  addSwingFrame,
  createMovers,
} from "./equipment";
import { addPads, addPaths } from "./parkGround";
import { createLightPools } from "../parts/lightPools";

/**
 * The park's build in small steps (docs/adr/0019, 12C addendum): the paths; the rubber and sand pads
 * under the equipment; one step for each group of equipment (swings, slide and tower, monkey bars, seesaw and
 * sandbox); the benches; the trees; the lamps, bins and fountain; the merging into meshes. The
 * lamp heads are warm glass with a night light pool under each (stage 15 QA). The
 * moving parts (each swing seat, the seesaw plank) are meshes of their own on named pivots
 * (`PARK_NAMES`). `foliageScale` below 1 (the low tier) leaves out the trees, lamps and bins that are
 * not essential and the equipment's bolt heads (the chains get fewer links); the equipment and the
 * benches are always built whole. With `models` (stage 15E') the benches, crates, bins and the
 * cabinet are Poly Haven models in one mesh (`park:atlas`); without them procedural stand-ins are drawn. Everything is in world
 * coordinates, so the group stays at the origin. A step only adds parts to the park's batches (or
 * makes a mesh); `finish` returns the group the last steps filled.
 */
export function createParkBuild(
  mats: MaterialSet,
  foliageScale = 1,
  models?: ModelSet,
): DistrictContent {
  const batches = createParkBatches();
  const group = new Group();
  group.name = PARK_NAMES.group;
  return {
    steps: [
      () => addPaths(batches),
      () => addPads(batches),
      () => addSwingFrame(batches, foliageScale),
      () => addSlideAndTower(batches, foliageScale),
      () => addMonkeyBars(batches, foliageScale),
      () => addSeesawAndSandbox(batches, foliageScale),
      () => addBenches(batches, models),
      () => addTrees(batches, foliageScale),
      () => addFurniture(batches, foliageScale, models),
      () => group.add(...createMovers(mats, foliageScale)),
      ...mergeSteps(batches, mats, group, models),
      () => {
        const pools = createLightPools("park", mats, foliageScale);
        if (pools) group.add(pools);
      },
    ],
    finish: () => group,
  };
}

/** The whole park at once (tests, budgets). */
export function createPark(mats: MaterialSet, foliageScale = 1, models?: ModelSet): Group {
  const content = createParkBuild(mats, foliageScale, models);
  for (const step of content.steps) step();
  return content.finish() as Group;
}

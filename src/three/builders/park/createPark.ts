import { Group } from "three";

import { PARK_NAMES } from "@/config/park";

import type { MaterialSet } from "@/three/materials/createMaterialSet";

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

/**
 * The park's build in small steps (docs/adr/0019, 12C addendum): the paths; the pads under the
 * equipment; one step for each group of equipment (swings, slide and tower, monkey bars, seesaw and
 * sandbox); the benches; the trees; the lamps, bins and fountain; the merging into meshes. The
 * moving parts (each swing seat, the seesaw plank) are meshes of their own on named pivots
 * (`PARK_NAMES`). `foliageScale` below 1 (the low tier) leaves out the trees, lamps and bins that are
 * not essential; the equipment and the benches are always built whole. Everything is in world
 * coordinates, so the group stays at the origin. A step only adds parts to the park's batches (or
 * makes a mesh); `finish` returns the group the last steps filled.
 */
export function createParkBuild(mats: MaterialSet, foliageScale = 1): DistrictContent {
  const batches = createParkBatches();
  const group = new Group();
  group.name = PARK_NAMES.group;
  return {
    steps: [
      () => addPaths(batches),
      () => addPads(batches),
      () => addSwingFrame(batches),
      () => addSlideAndTower(batches),
      () => addMonkeyBars(batches),
      () => addSeesawAndSandbox(batches),
      () => addBenches(batches),
      () => addTrees(batches, foliageScale),
      () => addFurniture(batches, foliageScale),
      () => group.add(...createMovers(mats)),
      ...mergeSteps(batches, mats, group),
    ],
    finish: () => group,
  };
}

/** The whole park at once (tests, budgets). */
export function createPark(mats: MaterialSet, foliageScale = 1): Group {
  const content = createParkBuild(mats, foliageScale);
  for (const step of content.steps) step();
  return content.finish() as Group;
}

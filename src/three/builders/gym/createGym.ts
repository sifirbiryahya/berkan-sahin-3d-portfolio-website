import { Group } from "three";

import { BENCH_BAR_REST, GYM_NAMES, GYM_PALMS } from "@/config/gym";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import type { DistrictContent } from "../districtContent";
import { movingMesh } from "../park/batches";
import { isBuilt } from "../park/decor";
import { createGymBatches, mergeSteps, type GymBatches } from "./batches";
import { addPaths, addPlatform, addRail } from "./ground";
import { palmParts } from "./palm";
import { addBenches, addShow } from "./show";
import { addBenchPress, addPullup, addSitup, barbellParts } from "./stations";

/** The palms on the sand; the low tier keeps only the essential ones. */
function addPalms(batches: GymBatches, foliageScale: number): void {
  for (const palm of GYM_PALMS) {
    if (!isBuilt(palm.essential, foliageScale)) continue;
    const parts = palmParts(palm.seed);
    const matrix = instanceMatrix({ x: palm.x, y: 0, z: palm.z }, palm.yawDeg, palm.scale);
    batches.timber.add(parts.trunk, matrix);
    batches.foliage.add(parts.crown, matrix);
  }
}

/** The barbell of the bench press, on a named pivot at its rack (the exercise carries it by name). */
function createBarbell(mats: MaterialSet): Group {
  const pivot = new Group();
  pivot.name = GYM_NAMES.barbell;
  pivot.position.set(BENCH_BAR_REST.x, BENCH_BAR_REST.y, BENCH_BAR_REST.z);
  pivot.add(movingMesh(`${pivot.name}:mesh`, barbellParts(), mats));
  return pivot;
}

/**
 * The gym's build in small steps (docs/adr/0019, 12D): the platform and the paths, the rail, the
 * three stations (pull-up, bench press, sit-up), the show equipment and the beach dressing, the
 * benches, the palms, the barbell, and the merging into meshes. The moving barbell is a mesh of
 * its own on a named pivot (`GYM_NAMES.barbell`). `foliageScale` below 1 (the low tier) leaves out the
 * palms and the dressing that are not essential; the stations and the benches are always built
 * whole. Everything is in world coordinates, so the group stays at the origin. A step only adds
 * parts to the gym's batches (or makes a mesh); `finish` returns the group the last steps filled.
 */
export function createGymBuild(mats: MaterialSet, foliageScale = 1): DistrictContent {
  const batches = createGymBatches();
  const group = new Group();
  group.name = GYM_NAMES.group;
  return {
    steps: [
      () => {
        addPaths(batches);
        addPlatform(batches);
      },
      () => addRail(batches),
      () => addPullup(batches),
      () => {
        addBenchPress(batches);
        addSitup(batches);
      },
      () => addShow(batches, foliageScale),
      () => addBenches(batches),
      () => addPalms(batches, foliageScale),
      () => group.add(createBarbell(mats)),
      ...mergeSteps(batches, mats, group),
    ],
    finish: () => group,
  };
}

/** The whole gym at once (tests, budgets). */
export function createGym(mats: MaterialSet, foliageScale = 1): Group {
  const content = createGymBuild(mats, foliageScale);
  for (const step of content.steps) step();
  return content.finish() as Group;
}

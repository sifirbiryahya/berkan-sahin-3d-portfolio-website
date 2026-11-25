import { Group } from "three";

import { BENCH_BAR_REST, GYM_NAMES, GYM_PALMS } from "@/config/gym";
import { DISTRICT_MODELS, MODEL_BODY_PART, type ModelMaterial } from "@/config/models";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { MeshBatch } from "@/three/geometry/batch";
import type { ModelSet } from "@/three/models/modelSet";
import { TRUNK_PART } from "@/three/models/modelParts";

import type { DistrictContent } from "../districtContent";
import { movingMesh } from "../park/batches";
import { isBuilt } from "../park/decor";
import { createGymBatches, mergeSteps, type GymBatches } from "./batches";
import { addPaths, addPlatform, addRail } from "./ground";
import { palmParts } from "./palm";
import { addBenches, addGateSign, addShow } from "./show";
import { addBenchPress, addPullup, addSitup, barbellParts } from "./stations";

/** The gym batch a model of the given material (its crown) joins: the gym has a mesh for each of these. */
function batchOfMaterial(batches: GymBatches, material: ModelMaterial): MeshBatch {
  switch (material) {
    case "foliage":
      return batches.foliage;
    case "flat":
      return batches.flat;
    default:
      throw new Error(`The gym has no mesh for the "${material}" material`);
  }
}

/**
 * The palms on the sand; the low tier keeps only the essential ones. With the baked Nature Kit
 * palms (`models`, stage 15E) every other palm leans (`palm-bend`): the trunk on the flat mesh, the
 * fronds on the mesh the manifest names for the model (the faceted foliage one). Without them each palm is grown from its seed.
 */
function addPalms(batches: GymBatches, foliageScale: number, models?: ModelSet): void {
  const ids = DISTRICT_MODELS.gym.palms;
  const modelled = models !== undefined && ids.every((id) => models.has(id));
  GYM_PALMS.forEach((palm, index) => {
    if (!isBuilt(palm.essential, foliageScale)) return;
    const matrix = instanceMatrix({ x: palm.x, y: 0, z: palm.z }, palm.yawDeg, palm.scale);
    const id = ids[index % ids.length];
    if (models && modelled && id) {
      batches.flat.add(models.geometryOf(id, TRUNK_PART), matrix);
      batchOfMaterial(batches, models.materialOf(id)).add(
        models.geometryOf(id, MODEL_BODY_PART),
        matrix,
      );
      return;
    }
    const parts = palmParts(palm.seed);
    batches.timber.add(parts.trunk, matrix);
    batches.foliage.add(parts.crown, matrix);
  });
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
export function createGymBuild(
  mats: MaterialSet,
  foliageScale = 1,
  models?: ModelSet,
): DistrictContent {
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
      () => {
        addShow(batches, foliageScale);
        addGateSign(batches);
      },
      () => addBenches(batches, models),
      () => addPalms(batches, foliageScale, models),
      () => group.add(createBarbell(mats)),
      ...mergeSteps(batches, mats, group),
    ],
    finish: () => group,
  };
}

/** The whole gym at once (tests, budgets). */
export function createGym(mats: MaterialSet, foliageScale = 1, models?: ModelSet): Group {
  const content = createGymBuild(mats, foliageScale, models);
  for (const step of content.steps) step();
  return content.finish() as Group;
}

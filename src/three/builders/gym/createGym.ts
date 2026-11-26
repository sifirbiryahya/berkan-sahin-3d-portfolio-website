import { Group, type Mesh } from "three";

import {
  BATTLE_ROPE,
  BENCH_BAR_REST,
  CABLE_STATION,
  CHALK_BUCKET,
  DUMBBELL_RACK,
  GYM_MIRROR,
  GYM_NAMES,
  GYM_PALMS,
  GYM_PLATFORM,
  HEAVY_BAG,
  KETTLEBELLS,
  MEDICINE_BALLS,
  PLATE_TREE,
  PLYO_BOXES,
  POWER_RACK,
  TRACTOR_TYRE,
  gymDetail,
  type GymDetail,
} from "@/config/gym";
import { DISTRICT_MODELS, MODEL_BODY_PART, type ModelMaterial } from "@/config/models";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { MeshBatch } from "@/three/geometry/batch";
import type { ModelSet } from "@/three/models/modelSet";
import { TRUNK_PART } from "@/three/models/modelParts";

import type { DistrictContent } from "../districtContent";
import { movingMesh } from "../park/batches";
import { isBuilt } from "../park/decor";
import { createGymBatches, itemSink, mergeSteps, type GymBatches } from "./batches";
import { addCableStation } from "./cable";
import { addBattleRope, addHeavyBag, addPlyoBoxes, addTractorTyre } from "./conditioning";
import {
  addChalkBucket,
  addDumbbellRack,
  addKettlebells,
  addMedicineBalls,
  addPlateTree,
} from "./freeWeights";
import { addMirror } from "./mirror";
import { addPowerRack } from "./powerRack";
import { addPaths, addPlatform, addRail } from "./ground";
import { palmParts } from "./palm";
import { addFloodlights } from "./floodlights";
import { createLightPools } from "../parts/lightPools";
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

/**
 * The barbell of the bench press, on a named pivot at its rack (the exercise carries it by name):
 * two meshes, the rubber plates (flat material) and the chrome bar (metal), both moving with it.
 */
function createBarbell(mats: MaterialSet, detail: GymDetail): Group {
  const pivot = new Group();
  pivot.name = GYM_NAMES.barbell;
  pivot.position.set(BENCH_BAR_REST.x, BENCH_BAR_REST.y, BENCH_BAR_REST.z);
  const parts = barbellParts(detail);
  const plates: Mesh = movingMesh(`${pivot.name}:mesh`, parts.flat, mats);
  const bar: Mesh = movingMesh(`${pivot.name}:metal`, parts.metal, mats, mats.metal);
  pivot.add(plates, bar);
  return pivot;
}

/** The racks and machines along the north side: the power rack and the cable crossover. */
function addRackZone(batches: GymBatches, foliageScale: number): void {
  const detail = gymDetail(foliageScale);
  if (isBuilt(POWER_RACK.essential, foliageScale)) addPowerRack(batches, detail);
  if (isBuilt(CABLE_STATION.essential, foliageScale)) addCableStation(batches, detail);
  if (isBuilt(GYM_MIRROR.essential, foliageScale)) addMirror(batches);
}

/** The free weights: the dumbbell rack, the plate tree, the kettlebells, the medicine balls, the chalk. */
function addFreeWeights(batches: GymBatches, foliageScale: number): void {
  const detail = gymDetail(foliageScale);
  const lift = GYM_PLATFORM.lift;
  if (isBuilt(DUMBBELL_RACK.essential, foliageScale)) {
    addDumbbellRack(itemSink(batches, DUMBBELL_RACK.item, lift), detail);
  }
  if (isBuilt(PLATE_TREE.essential, foliageScale)) {
    addPlateTree(itemSink(batches, PLATE_TREE.item, lift), detail);
  }
  if (isBuilt(KETTLEBELLS.essential, foliageScale)) {
    addKettlebells(itemSink(batches, KETTLEBELLS.item, lift), detail);
  }
  if (isBuilt(MEDICINE_BALLS.essential, foliageScale)) {
    addMedicineBalls(itemSink(batches, MEDICINE_BALLS.item, lift), detail);
  }
  if (isBuilt(CHALK_BUCKET.essential, foliageScale)) {
    addChalkBucket(itemSink(batches, CHALK_BUCKET.item, lift), detail);
  }
}

/** The conditioning corner: the heavy bag, the plyo boxes, the battle rope and the tractor tyre. */
function addConditioning(batches: GymBatches, foliageScale: number): void {
  const detail = gymDetail(foliageScale);
  if (isBuilt(HEAVY_BAG.essential, foliageScale)) addHeavyBag(batches, detail);
  if (isBuilt(PLYO_BOXES.essential, foliageScale)) addPlyoBoxes(batches, detail);
  if (isBuilt(BATTLE_ROPE.essential, foliageScale)) addBattleRope(batches, detail);
  if (isBuilt(TRACTOR_TYRE.essential, foliageScale)) addTractorTyre(batches, detail);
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
  const detail = gymDetail(foliageScale);
  const group = new Group();
  group.name = GYM_NAMES.group;
  return {
    steps: [
      () => {
        addPaths(batches);
        addPlatform(batches, detail);
      },
      () => addRail(batches),
      () => addPullup(batches, detail),
      () => {
        addBenchPress(batches, detail);
        addSitup(batches, detail);
      },
      () => {
        addShow(batches, foliageScale);
        addGateSign(batches);
        addFloodlights(batches);
      },
      () => addRackZone(batches, foliageScale),
      () => addFreeWeights(batches, foliageScale),
      () => addConditioning(batches, foliageScale),
      () => addBenches(batches, models),
      () => addPalms(batches, foliageScale, models),
      () => group.add(createBarbell(mats, detail)),
      ...mergeSteps(batches, mats, group),
      () => {
        const pools = createLightPools("gym", mats, foliageScale);
        if (pools) group.add(pools);
      },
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

import { Group } from "three";

import {
  BATTLE_ROPE,
  CHALK_BUCKET,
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
} from "@/config/gym";
import { DISTRICT_MODELS, MODEL_BODY_PART } from "@/config/models";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";
import { TRUNK_PART } from "@/three/models/modelParts";

import type { DistrictContent } from "../districtContent";
import { isBuilt } from "../park/decor";
import {
  batchOfMaterial,
  createGymBatches,
  fineBatches,
  itemSink,
  mergeSteps,
  type GymBatches,
} from "./batches";
import { addBattleRope, addHeavyBag, addPlyoBoxes, addTractorTyre } from "./conditioning";
import { addChalkBucket, addKettlebells, addMedicineBalls, addPlateTree } from "./freeWeights";
import { addHall } from "./hall";
import { addMachines } from "./machines";
import { addMirror } from "./mirror";
import { addPowerRack } from "./powerRack";
import { addPaths, addPlatform, addRail } from "./ground";
import { palmParts } from "./palm";
import { addFloodlights } from "./floodlights";
import { createLightPools } from "../parts/lightPools";
import { addBenches, addGateSign, addShow } from "./show";
import { addEzStand, createStationParts } from "./stationParts";
import { addPullup, addSitup } from "./stations";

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

/** The racks along the north side: the power rack and the mirror (the baked machines are `addMachines`). */
function addRackZone(batches: GymBatches, foliageScale: number): void {
  const detail = gymDetail(foliageScale);
  if (isBuilt(POWER_RACK.essential, foliageScale)) addPowerRack(batches, detail);
  if (isBuilt(GYM_MIRROR.essential, foliageScale)) addMirror(batches);
}

/** The free weights: the plate tree, the kettlebells, the medicine balls, the chalk. */
function addFreeWeights(batches: GymBatches, foliageScale: number): void {
  const detail = gymDetail(foliageScale);
  const lift = GYM_PLATFORM.lift;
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

/**
 * The conditioning corner: the heavy bag, the plyo boxes, the battle rope (flat on the floor, so
 * with the `small` things) and the tractor tyre.
 */
function addConditioning(batches: GymBatches, small: GymBatches, foliageScale: number): void {
  const detail = gymDetail(foliageScale);
  if (isBuilt(HEAVY_BAG.essential, foliageScale)) addHeavyBag(batches, detail);
  if (isBuilt(PLYO_BOXES.essential, foliageScale)) addPlyoBoxes(batches, detail);
  if (isBuilt(BATTLE_ROPE.essential, foliageScale)) addBattleRope(small, detail);
  if (isBuilt(TRACTOR_TYRE.essential, foliageScale)) addTractorTyre(batches, detail);
}

/**
 * The gym's build in small steps (docs/adr/0019, 12D; stage 16): the platform and the paths, the
 * rail, the procedural stations (pull-up, sit-up), the show equipment and the beach dressing, the
 * baked machines on the platform (the bench press's bench, the racks) and in the machine hall with
 * its floor and awning, the benches, the palms, the stations' moving parts, and the merging into
 * meshes. The machines join the gym's material meshes (no draw call each). Each moving part (the
 * barbells, the free dumbbells, the EZ bar, the lat pulldown's bar) has a pivot named as the part
 * (`GYM_NAMES`, stage 16D); the equal weights are drawn together (`stationParts.ts`). `foliageScale` below 1 (the low tier) leaves out the
 * palms, the spare machines and the dressing that are not essential; the stations and the benches are always built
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
  // The desktop tiers draw the low machines and the small gear apart, to leave them out from far off;
  // the low tier would pay two calls for that, and draws them with the rest.
  const split = foliageScale >= 1;
  const small = split ? fineBatches(batches) : batches;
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
      () => addSitup(batches, detail),
      () => {
        addShow(batches, foliageScale);
        addGateSign(batches);
        addFloodlights(batches);
      },
      () => addRackZone(batches, foliageScale),
      () => addFreeWeights(small, foliageScale),
      () => addMachines(batches, "platform", foliageScale, models, split),
      () => addHall(batches, detail),
      () => addMachines(batches, "hall", foliageScale, models, split),
      () => addConditioning(batches, small, foliageScale),
      () => addBenches(batches, models),
      () => addPalms(batches, foliageScale, models),
      () => {
        addEzStand(batches);
        for (const part of createStationParts(mats, detail, models)) group.add(part);
      },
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

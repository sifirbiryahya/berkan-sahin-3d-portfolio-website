import { Group } from "three";

import { LUNAPARK_NAMES } from "@/config/lunapark/names";

import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import type { DistrictContent } from "../districtContent";
import { createLightPools } from "../parts/lightPools";
import { addBalloonMeshes, addBalloonStall } from "./balloonStall";
import { createLunaparkBatches, mergeSteps } from "./batches";
import { addBumperArena, addBumperCars } from "./bumper";
import { addCarousel, addGarden, addHorses, addKerbs, addKioskQueue } from "./carousel";
import { addCar, addCoaster } from "./coaster";
import { addArch, addBenches, addBins, addLanterns, addLightStrings } from "./entrance";
import { addPlaces } from "./places";
import { addShip, addShipStanding } from "./ship";
import { addFairSigns } from "./signs";
import { addCabin, addWheel, addWheelStanding } from "./wheel";

/**
 * The fun fair's build in small steps (docs/adr/0019, 12F; its models are of stage 18, docs/adr/0024):
 * the kerbs of the paths and the arch, the light strings, lanterns, benches and bins, the placed models, the
 * roller coaster, the bumper cars' arena, each ride's standing parts and its moving parts, and the merging into meshes: what
 * stands is `lunapark:flat` (the timber parts too, with the timber's colours), `metal`, `atlas` (the
 * models with a picture) and `bulbs`; each ride has up to four of its own on a named pivot the ride
 * driver turns (`rideMeshName`), and the cabins, the horses, the
 * train's cars and the bumper cars are instances. Then the night light
 * pools (`lunapark:light-pools`, one instanced mesh, hidden by day). `foliageScale` below 1 (the low
 * tier) hangs only the essential light strings and fewer bulbs on the rides, and its model set holds
 * the light version of every model; the cabins and the horses are always twelve, so a ride works
 * the same on every tier. Everything standing is in world coordinates, so the group stays at the
 * origin; a ride's moving parts are in the frame of its pivot. Without a model its object is drawn
 * by code, to the same measures.
 */
export function createLunaparkBuild(
  mats: MaterialSet,
  foliageScale = 1,
  models?: ModelSet,
): DistrictContent {
  const batches = createLunaparkBatches();
  const group = new Group();
  group.name = LUNAPARK_NAMES.group;
  return {
    steps: [
      () => {
        addKerbs(batches);
        addArch(batches, foliageScale);
      },
      () => addLightStrings(batches, foliageScale),
      () => {
        addLanterns(batches);
        addBenches(batches, models);
        addBins(batches, models);
      },
      () => {
        addPlaces(batches, models);
        addFairSigns(batches, foliageScale, models);
      },
      () => {
        addCoaster(batches, foliageScale, models);
        addCar(batches, models);
      },
      () => {
        addBumperArena(batches, foliageScale);
        addBumperCars(batches, models);
      },
      () => addBalloonStall(batches, foliageScale, models),
      () => {
        addWheelStanding(batches, models);
        addCabin(batches, models);
      },
      () => addWheel(batches, foliageScale, models),
      () => addGarden(batches, models),
      () => addKioskQueue(batches),
      () => {
        addCarousel(batches, foliageScale, models);
        addHorses(batches, models);
      },
      () => {
        addShipStanding(batches);
        addShip(batches, models);
      },
      ...mergeSteps(batches, mats, group, models),
      () => addBalloonMeshes(batches, mats, group),
      () => {
        const pools = createLightPools("lunapark", mats, foliageScale);
        if (pools) group.add(pools);
      },
    ],
    finish: () => group,
  };
}

/** The whole fun fair at once (tests, budgets). */
export function createLunapark(mats: MaterialSet, foliageScale = 1, models?: ModelSet): Group {
  const content = createLunaparkBuild(mats, foliageScale, models);
  for (const step of content.steps) step();
  return content.finish() as Group;
}

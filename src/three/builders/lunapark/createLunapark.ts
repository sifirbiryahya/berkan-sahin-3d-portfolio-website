import { Group } from "three";

import { LUNAPARK_NAMES } from "@/config/lunapark/names";

import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import type { DistrictContent } from "../districtContent";
import { createLightPools } from "../parts/lightPools";
import { createLunaparkBatches, mergeSteps } from "./batches";
import { addCabin, addWheel, addWheelStanding } from "./wheel";
import { addCarousel, addHorse, addPaths } from "./carousel";
import { addArch, addBenches, addBooth, addLightStrings, addStalls } from "./entrance";
import { addShip, addShipStanding } from "./ship";
import { addCoaster } from "./coaster";
import { addDartStall, addLanterns, addProps, addSignBoards } from "./props";

/**
 * The fun fair's build in small steps (docs/adr/0019, 12F): the paths, the arch and the booth, the
 * light strings and the benches, the props, the dart stall and the coaster, each ride's standing
 * parts and its moving parts, and the merging into fourteen meshes (`lunapark:flat` (the timber parts
 * too, with the timber's colours), `metal` (stage 15E': chrome, steel and brass), `atlas` (the
 * Poly Haven props) and `bulbs` standing; `wheel` (metal), `wheel-bulbs`, `cabins`, `carousel`,
 * `carousel-metal`, `carousel-bulbs`, `horses`, `ship`, `ship-metal` and `ship-bulbs` (glass, stage 15F) moving, each on a named pivot the
 * ride driver turns), then the night light pools (`lunapark:light-pools`, one instanced mesh, hidden by
 * day). `foliageScale` below 1 (the low tier) hangs only half of the light strings and leaves out
 * the wheel's cross lattice and the canopy's scalloped hem; the cabins and the horses are always
 * twelve, so a ride works the same on every tier. Everything standing is in world coordinates, so
 * the group stays at the origin; a ride's moving parts are in the frame of its pivot.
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
        addPaths(batches);
        addArch(batches, models);
      },
      () => {
        addBooth(batches, models);
        addStalls(batches, models);
      },
      () => addLightStrings(batches, foliageScale),
      () => addBenches(batches, models),
      () => {
        addDartStall(batches, models);
        addProps(batches, models);
        addLanterns(batches);
        addSignBoards(batches);
      },
      () => addCoaster(batches, models),
      () => {
        addWheelStanding(batches);
        addCabin(batches);
      },
      () => addWheel(batches, foliageScale),
      () => {
        addCarousel(batches, foliageScale);
        addHorse(batches);
      },
      () => {
        addShipStanding(batches);
        addShip(batches);
      },
      ...mergeSteps(batches, mats, group, models),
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

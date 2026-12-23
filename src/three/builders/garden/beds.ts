import { BED_STYLE, GARDEN_FLOWER_BEDS, type FlowerBed } from "@/config/garden";

import { instanceMatrix } from "@/three/geometry/instantiate";
import { mulberry32 } from "@/three/geometry/rng";

import { SPECIES_BUILDERS } from "../flowers/species";
import { block } from "../parts/style";
import type { GardenBatches } from "./batches";
import { planBedClumps, type PlannedClump } from "./bedPlan";
import { bedMound, type Mound } from "./mound";

/** The stone kerb, the soil and the leafy mound of one bed (drawn once); returns its mound. */
function addBedGround(batches: GardenBatches, bed: FlowerBed, index: number): Mound {
  const { kerb, soil } = BED_STYLE;
  batches.stone.add(
    block({
      size: { x: bed.width, y: kerb.height, z: bed.depth },
      at: { x: bed.center.x, y: kerb.height / 2, z: bed.center.z },
      surface: "stone",
      color: index % 2 === 0 ? kerb.color : kerb.colorDark,
      omit: ["ny"],
    }),
  );
  batches.flat.add(
    block({
      size: { x: bed.width - soil.inset * 2, y: soil.thickness, z: bed.depth - soil.inset * 2 },
      at: { x: bed.center.x, y: kerb.height + soil.thickness / 2, z: bed.center.z },
      surface: null,
      color: soil.color,
      omit: ["ny"],
    }),
  );
  const mound = bedMound(bed);
  batches.canopy.add(mound.geometry);
  return mound;
}

/** Builds one clump and adds its parts to the batches, its foot in its bed's mound. */
function addClump(batches: GardenBatches, clump: PlannedClump, mound: Mound | undefined): void {
  const { kerb, soil, mound: style } = BED_STYLE;
  const parts = SPECIES_BUILDERS[clump.species](mulberry32(clump.seed), clump.color);
  const foot = kerb.height + soil.thickness + (mound?.heightAt(clump.x, clump.z) ?? 0);
  const matrix = instanceMatrix(
    { x: clump.x, y: foot - style.plantSink, z: clump.z },
    clump.yawDeg,
    clump.scale,
  );
  for (const part of parts.leaves) batches.leaves.add(part, matrix);
  for (const part of parts.blooms) batches.petals.add(part, matrix);
  for (const part of parts.shrub) batches.canopy.add(part, matrix);
}

/**
 * The flower beds in small steps: planning the clumps (a step of its own), the beds' ground in
 * `BED_STYLE.groundChunks` steps, then the clumps in `BED_STYLE.buildChunks` steps (`foliageScale`
 * thins them on the low tier). Every step is only a few milliseconds.
 */
export function bedSteps(batches: GardenBatches, foliageScale: number): (() => void)[] {
  let plan: PlannedClump[] | undefined;
  const share = foliageScale < 1 ? foliageScale * BED_STYLE.thinnedShare : foliageScale;
  const planned = () => (plan ??= planBedClumps(share));
  const mounds = new Map<string, Mound>();
  const steps: (() => void)[] = [() => void planned()];
  const bedsPerChunk = Math.ceil(GARDEN_FLOWER_BEDS.length / BED_STYLE.groundChunks);
  for (let chunk = 0; chunk < BED_STYLE.groundChunks; chunk += 1) {
    steps.push(() => {
      GARDEN_FLOWER_BEDS.forEach((bed, index) => {
        if (Math.floor(index / bedsPerChunk) !== chunk) return;
        mounds.set(bed.id, addBedGround(batches, bed, index));
      });
    });
  }
  for (let chunk = 0; chunk < BED_STYLE.buildChunks; chunk += 1) {
    steps.push(() => {
      const clumps = planned();
      const size = Math.ceil(clumps.length / BED_STYLE.buildChunks);
      for (const clump of clumps.slice(chunk * size, (chunk + 1) * size)) {
        addClump(batches, clump, mounds.get(clump.bedId));
      }
    });
  }
  return steps;
}

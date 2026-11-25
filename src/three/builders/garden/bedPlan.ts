import { BED_STYLE, GARDEN_FLOWER_BEDS, type FlowerBed } from "@/config/garden";
import type { FlowerSpeciesId } from "@/config/flowers";

import { between, mulberry32, spread } from "@/three/geometry/rng";

import { speciesPalette } from "../flowers/species";
import { takeScaled } from "../scatter";
import { spreadOrder } from "./parts";

const HALF = 0.5;
const FULL_TURN_DEG = 360;

/** One clump of a flower bed, decided but not built. */
export interface PlannedClump {
  bedId: string;
  species: FlowerSpeciesId;
  color: string;
  x: number;
  z: number;
  yawDeg: number;
  scale: number;
  seed: number;
}

interface Ranked {
  clump: PlannedClump;
  /** Its place in its own bed's order (0..1): the clumps of every bed are interleaved by it. */
  rank: number;
  bedIndex: number;
}

/** Picks a species of the bed's mix, by share. */
function pickSpecies(bed: FlowerBed, value: number): FlowerSpeciesId {
  const total = bed.mix.reduce((sum, entry) => sum + entry.share, 0);
  let left = value * total;
  for (const entry of bed.mix) {
    left -= entry.share;
    if (left < 0) return entry.species;
  }
  const last = bed.mix[bed.mix.length - 1];
  if (!last) throw new Error(`Flower bed ${bed.id} has no species`);
  return last.species;
}

/** The clumps of one bed: a jittered grid, in an order whose prefixes cover the whole bed. */
function planBed(bed: FlowerBed, bedIndex: number): Ranked[] {
  const random = mulberry32(bed.seed);
  const scale = bed.scale ?? BED_STYLE.scale;
  const usableX = Math.max(0, bed.width - BED_STYLE.edgeInset * 2);
  const usableZ = Math.max(0, bed.depth - BED_STYLE.edgeInset * 2);
  const cell = 1 / Math.sqrt(bed.density * BED_STYLE.densityScale);
  const columns = Math.max(1, Math.round(usableX / cell));
  const rows = Math.max(1, Math.round(usableZ / cell));
  const cellX = usableX / columns;
  const cellZ = usableZ / rows;
  const spots: { x: number; z: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      // Jittered inside the bed (the jitter may use up half of the edge margin too).
      const x =
        bed.center.x - usableX / 2 + (column + HALF) * cellX + spread(random, cellX * bed.jitter);
      const z =
        bed.center.z - usableZ / 2 + (row + HALF) * cellZ + spread(random, cellZ * bed.jitter);
      const slack = BED_STYLE.edgeInset * HALF;
      spots.push({
        x: Math.min(
          bed.center.x + usableX / 2 + slack,
          Math.max(bed.center.x - usableX / 2 - slack, x),
        ),
        z: Math.min(
          bed.center.z + usableZ / 2 + slack,
          Math.max(bed.center.z - usableZ / 2 - slack, z),
        ),
      });
    }
  }
  const ordered = spreadOrder(spots);
  return ordered.map((spot, index) => {
    const species = pickSpecies(bed, random());
    const palette = bed.palette ?? speciesPalette(species);
    const color = palette[Math.floor(random() * palette.length)] ?? palette[0];
    if (color === undefined) throw new Error(`Flower bed ${bed.id} has no colours`);
    return {
      clump: {
        bedId: bed.id,
        species,
        color,
        x: spot.x,
        z: spot.z,
        yawDeg: bed.yawDeg ?? random() * FULL_TURN_DEG,
        scale: between(random, scale.min, scale.max),
        seed: bed.seed * BED_STYLE.seedStride + index,
      },
      rank: (index + HALF) / ordered.length,
      bedIndex,
    };
  });
}

/**
 * Every clump of every bed, in an order whose prefixes cover all the beds evenly (a thinned tier
 * builds the first part of the list: `takeScaled(…, foliageScale)`). Pure and seeded: the same call
 * gives the same garden.
 */
export function planBedClumps(
  foliageScale = 1,
  beds: readonly FlowerBed[] = GARDEN_FLOWER_BEDS,
): PlannedClump[] {
  const ranked = beds.flatMap((bed, index) => planBed(bed, index));
  ranked.sort((a, b) => a.rank - b.rank || a.bedIndex - b.bedIndex);
  return takeScaled(
    ranked.map((entry) => entry.clump),
    foliageScale,
  );
}

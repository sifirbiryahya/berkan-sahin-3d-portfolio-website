import { FOREST, GROUND_COVER } from "@/config/flora";
import { DOOR_LANES, PROP_CLEARANCE, insideHouseFootprint } from "@/config/props";
import { PIER } from "@/config/scenery";
import { COAST_X, WORLD_HOUSE_LIST } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { between, mulberry32, type Random } from "@/three/geometry/rng";

import { landHeight, pathAmount } from "./terrain";

/**
 * Seeded scatter of the generated vegetation: the far forests, the grass tufts and the wild flowers.
 * Pure functions (no three objects): the same seed always gives the same layout, and the counts
 * are scaled by the quality tier's `foliageScale` by taking the first part of the list (the lists
 * are interleaved so that a prefix still covers the whole land, only thinner).
 */

export interface Planting {
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  scale: number;
}

const FULL_TURN_DEG = 360;
/** The land south of the plaza is behind the camera: forests and cover start at this angle (degrees). */
const FOREST_ARC = { fromDeg: 120, toDeg: 350 };
/** Cluster size of the tufts and flowers (items per patch). */
const PATCH_SIZE = 8;
const PATCH_RADIUS_M = 4.5;

/** The first `ceil(count * scale)` items of a list (never below one while the list has items). */
export function scaledCount(total: number, scale: number): number {
  return Math.min(total, Math.max(total > 0 ? 1 : 0, Math.round(total * scale)));
}

export function takeScaled<T>(items: readonly T[], scale: number): T[] {
  return items.slice(0, scaledCount(items.length, scale));
}

/** Is the ground point clear for ground cover: off the cobbles, houses, door lanes, quay and pier? */
export function isCoverFree(x: number, z: number, minRadius: number): boolean {
  if (Math.hypot(x, z) < minRadius) return false;
  if (x > COAST_X - GROUND_COVER.quayMarginM) return false;
  const point = { x, z };
  for (const house of WORLD_HOUSE_LIST) {
    if (insideHouseFootprint(point, house, GROUND_COVER.houseMarginM)) return false;
    const dx = x - house.doorApproachPoint.x;
    const dz = z - house.doorApproachPoint.z;
    if (Math.hypot(dx, dz) < PROP_CLEARANCE.approach) return false;
  }
  const onPier =
    Math.abs(z - PIER.z) < PIER.width / 2 + GROUND_COVER.quayMarginM && x > PIER.startX;
  if (onPier) return false;
  return DOOR_LANES.every((lane) => {
    const abx = lane.to.x - lane.from.x;
    const abz = lane.to.z - lane.from.z;
    const t = Math.min(
      1,
      Math.max(0, ((x - lane.from.x) * abx + (z - lane.from.z) * abz) / (abx * abx + abz * abz)),
    );
    return (
      Math.hypot(x - (lane.from.x + abx * t), z - (lane.from.z + abz * t)) >=
      PROP_CLEARANCE.doorLane
    );
  });
}

function polar(random: Random, radius: { min: number; max: number }, arc = FOREST_ARC) {
  const angle = degToRad(between(random, arc.fromDeg, arc.toDeg));
  const distance = between(random, radius.min, radius.max);
  return { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance };
}

/** Forest trees (clumps of pines and round trees on the far land), kinds already decided. */
export interface ForestTree extends Planting {
  kind: "pine" | "round";
}

export function forestPlantings(): ForestTree[] {
  const random = mulberry32(FOREST.seed);
  const trees: ForestTree[] = [];
  const clumps = Array.from({ length: FOREST.clumps }, () => {
    const spot = polar(random, FOREST.distance);
    return {
      ...spot,
      radius: between(random, FOREST.clumpRadius.min, FOREST.clumpRadius.max),
      count: Math.round(between(random, FOREST.treesPerClump.min, FOREST.treesPerClump.max)),
    };
  }).filter((clump) => clump.x < COAST_X - FOREST.coastMarginM);

  // Interleaved: tree k of every clump comes before tree k + 1 of any, so a prefix is thinner, not smaller.
  const rounds = Math.max(0, ...clumps.map((clump) => clump.count));
  for (let k = 0; k < rounds; k += 1) {
    for (const clump of clumps) {
      if (k >= clump.count) continue;
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random()) * clump.radius;
      const x = clump.x + Math.cos(angle) * reach;
      const z = clump.z + Math.sin(angle) * reach;
      const kind = random() < FOREST.pineShare ? "pine" : "round";
      const yawDeg = random() * FULL_TURN_DEG;
      const scale = between(random, FOREST.scale.min, FOREST.scale.max);
      if (Math.hypot(x, z) < FOREST.minTreeRadius || x > COAST_X - FOREST.coastMarginM) continue;
      if (pathAmount(x, z) > FOREST.pathAvoid) continue;
      trees.push({ x, y: landHeight(x, z) - FOREST.sinkM, z, yawDeg, scale, kind });
    }
  }
  return trees;
}

/** Patches of items over an annulus: item i belongs to patch i % patches (so prefixes stay spread). */
function patchedPlantings(
  seed: number,
  count: number,
  radius: { min: number; max: number },
  scale: { min: number; max: number },
): Planting[] {
  const random = mulberry32(seed);
  const patches = Math.max(1, Math.ceil(count / PATCH_SIZE));
  const centres = Array.from({ length: patches }, () => polar(random, radius));
  const items: Planting[] = [];
  for (let i = 0; i < count; i += 1) {
    const centre = centres[i % patches];
    if (!centre) continue;
    for (let attempt = 0; attempt < GROUND_COVER.attempts; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random()) * PATCH_RADIUS_M;
      const x = centre.x + Math.cos(angle) * reach;
      const z = centre.z + Math.sin(angle) * reach;
      if (!isCoverFree(x, z, radius.min)) continue;
      if (pathAmount(x, z) > FOREST.pathAvoid) continue;
      items.push({
        x,
        y: landHeight(x, z),
        z,
        yawDeg: random() * FULL_TURN_DEG,
        scale: between(random, scale.min, scale.max),
      });
      break;
    }
  }
  return items;
}

export function tuftPlantings(): Planting[] {
  const { tufts, seed } = GROUND_COVER;
  return patchedPlantings(seed, tufts.count, tufts.radius, tufts.scale);
}

export function flowerPlantings(): Planting[] {
  const { flowers, seed } = GROUND_COVER;
  return patchedPlantings(seed + 1, flowers.count, flowers.radius, { min: 1, max: 1 });
}

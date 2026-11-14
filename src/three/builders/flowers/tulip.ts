import type { BufferGeometry } from "three";

import { FLOWER_SPECIES } from "@/config/flowers";

import { between } from "@/three/geometry/rng";

import {
  blades,
  emptyClump,
  groundPoint,
  growStem,
  polar,
  ramp,
  soup,
  standOn,
  whole,
  type SpeciesBuilder,
  type Triangle,
} from "./parts";

const TAU = Math.PI * 2;
const HALF = 0.5;
const SPEC = FLOWER_SPECIES.tulip;

/**
 * A closed cup of six petals: each a kite from the foot, widest at the cup's waist, narrowing to a
 * tip. Neighbouring petals share their edge points, so the cup is closed (12 triangles).
 */
function cup(color: string): BufferGeometry {
  const { petals, radius, height, waist, tip, shade } = SPEC.cup;
  const step = TAU / petals;
  const foot = polar(0, 0, 0);
  const triangles: Triangle[] = [];
  for (let i = 0; i < petals; i += 1) {
    const left = polar((i - HALF) * step, radius, height * waist);
    const right = polar((i + HALF) * step, radius, height * waist);
    const top = polar(i * step, radius * tip, height);
    triangles.push([foot, right, left], [left, right, top]);
  }
  return soup(triangles, color, ramp(shade, height));
}

/** A few tulips on stems of different heights, with long leaves round their foot. */
export const tulipClump: SpeciesBuilder = (random, color) => {
  const clump = emptyClump();
  const count = whole(random, SPEC.flowers);
  for (let i = 0; i < count; i += 1) {
    const base = groundPoint(random, SPEC.reach);
    const height = between(random, SPEC.height.min, SPEC.height.max);
    const stem = growStem(random, base, height, SPEC.stem);
    clump.leaves.push(stem.geometry);
    clump.blooms.push(standOn(cup(color), stem.top, stem.axis));
  }
  clump.leaves.push(...blades(random, SPEC.blades));
  return clump;
};

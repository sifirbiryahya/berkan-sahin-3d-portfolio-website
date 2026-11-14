import type { BufferGeometry } from "three";

import { FLOWER_SPECIES } from "@/config/flowers";
import { degToRad } from "@/lib/geometry";

import { between } from "@/three/geometry/rng";

import {
  blades,
  emptyClump,
  groundPoint,
  growStem,
  polar,
  soup,
  standOn,
  whole,
  type SpeciesBuilder,
  type Triangle,
} from "./parts";

const TAU = Math.PI * 2;
const HALF = 0.5;
/** An iris has three falls and three standards. */
const PER_RING = 3;
const SPEC = FLOWER_SPECIES.iris;

/**
 * An iris bloom opening along +y from the origin: three falls (kites) drooping out and down, three
 * standards (triangles) standing between them. 9 triangles in two parts (falls, standards).
 */
function bloom(color: string): BufferGeometry[] {
  const { fallLength, fallWidthDeg, fallDroopDeg, standardRadius, standardLength, shade } =
    SPEC.bloom;
  const droop = degToRad(fallDroopDeg);
  const fallSide = degToRad(fallWidthDeg) * HALF;
  const standardSide = degToRad(SPEC.bloom.standardWidthDeg) * HALF;
  const falls: Triangle[] = [];
  const standards: Triangle[] = [];
  for (let i = 0; i < PER_RING; i += 1) {
    const angle = (i / PER_RING) * TAU;
    const out = fallLength * Math.cos(droop);
    const down = -fallLength * Math.sin(droop);
    const foot = polar(angle, standardRadius * HALF, 0);
    const left = polar(angle - fallSide, out * HALF, down * HALF);
    const right = polar(angle + fallSide, out * HALF, down * HALF);
    falls.push([foot, left, right], [left, polar(angle, out, down), right]);

    const gap = angle + TAU / (PER_RING * 2);
    standards.push([
      polar(gap - standardSide, standardRadius, 0),
      polar(gap + standardSide, standardRadius, 0),
      polar(gap, standardRadius * HALF, standardLength),
    ]);
  }
  const [fallShade, standardShade] = shade;
  return [soup(falls, color, () => fallShade), soup(standards, color, () => standardShade)];
}

/** A few irises: tall stems with drooping and upright petals, and a fan of sword-like leaves. */
export const irisClump: SpeciesBuilder = (random, color) => {
  const clump = emptyClump();
  const count = whole(random, SPEC.flowers);
  for (let i = 0; i < count; i += 1) {
    const base = groundPoint(random, SPEC.reach);
    const height = between(random, SPEC.height.min, SPEC.height.max);
    const stem = growStem(random, base, height, SPEC.stem);
    clump.leaves.push(stem.geometry);
    for (const part of bloom(color)) clump.blooms.push(standOn(part, stem.top, stem.axis));
  }
  clump.leaves.push(...blades(random, SPEC.blades));
  return clump;
};

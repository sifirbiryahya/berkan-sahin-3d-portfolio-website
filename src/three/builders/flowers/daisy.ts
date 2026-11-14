import { FLOWER_SPECIES } from "@/config/flowers";

import { between } from "@/three/geometry/rng";

import {
  blades,
  disc,
  emptyClump,
  groundPoint,
  growStem,
  petalFan,
  standOn,
  whole,
  type SpeciesBuilder,
} from "./parts";

const SPEC = FLOWER_SPECIES.daisy;

/** A few daisies: white petals round a small yellow heart, on thin stems, with small leaves. */
export const daisyClump: SpeciesBuilder = (random, color) => {
  const clump = emptyClump();
  const { head } = SPEC;
  const count = whole(random, SPEC.flowers);
  for (let i = 0; i < count; i += 1) {
    const base = groundPoint(random, SPEC.reach);
    const height = between(random, SPEC.height.min, SPEC.height.max);
    const stem = growStem(random, base, height, SPEC.stem);
    clump.leaves.push(stem.geometry);
    const heart = disc(head.heartRadius, head.heartSides, head.heartLift, SPEC.heart);
    clump.blooms.push(
      standOn(petalFan(head.petals, head.radius, color, head.shade), stem.top, stem.axis),
      standOn(heart, stem.top, stem.axis),
    );
  }
  clump.leaves.push(...blades(random, SPEC.blades));
  return clump;
};

import { FLOWER_SPECIES } from "@/config/flowers";

import { between } from "@/three/geometry/rng";

import {
  blades,
  column,
  emptyClump,
  groundPoint,
  growStem,
  ramp,
  standOn,
  whole,
  type SpeciesBuilder,
} from "./parts";

const SPEC = FLOWER_SPECIES.rosemary;

/** A round tuft of thin grey-green stems, each ending in a tapered spike of small pale flowers (rosemary). */
export const rosemaryClump: SpeciesBuilder = (random, color) => {
  const clump = emptyClump();
  const { head } = SPEC;
  const count = whole(random, SPEC.spikes);
  for (let i = 0; i < count; i += 1) {
    const base = groundPoint(random, SPEC.reach);
    const height = between(random, SPEC.height.min, SPEC.height.max) - head.length;
    const stem = growStem(random, base, height, SPEC.stem);
    clump.leaves.push(stem.geometry);
    const spike = column(
      head.radius,
      head.radius * head.tip,
      head.length,
      head.sides,
      color,
      ramp(head.shade, head.length),
    );
    clump.blooms.push(standOn(spike, stem.top, stem.axis));
  }
  clump.leaves.push(...blades(random, SPEC.blades));
  return clump;
};

import { Vector3 } from "three";

import { FLOWER_SPECIES } from "@/config/flowers";
import { degToRad } from "@/lib/geometry";

import { between } from "@/three/geometry/rng";

import {
  blades,
  disc,
  emptyClump,
  growStem,
  petalFan,
  standOn,
  type SpeciesBuilder,
} from "./parts";

const SPEC = FLOWER_SPECIES.sunflower;

/**
 * One tall sunflower: a thick stem, two broad leaves, and a head that faces +z, tilted up: petals
 * round a dark heart that stands a little in front of them. (The garden turns the clump so the
 * head faces the way it should.)
 */
export const sunflowerClump: SpeciesBuilder = (random, color) => {
  const clump = emptyClump();
  const { head } = SPEC;
  const height = between(random, SPEC.height.min, SPEC.height.max);
  const stem = growStem(random, new Vector3(), height, SPEC.stem);
  clump.leaves.push(stem.geometry);
  clump.leaves.push(...blades(random, SPEC.blades, new Vector3(0, height * SPEC.leafHeight, 0)));
  const tilt = degToRad(head.tiltDeg);
  const facing = new Vector3(0, Math.sin(tilt), Math.cos(tilt));
  const heart = disc(head.heartRadius, head.heartSides, head.heartAhead, SPEC.heart);
  clump.blooms.push(
    standOn(petalFan(head.petals, head.radius, color, head.shade), stem.top, facing),
    standOn(heart, stem.top, facing),
  );
  return clump;
};

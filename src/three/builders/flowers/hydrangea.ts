import { Vector3 } from "three";

import { FLOWER_SPECIES } from "@/config/flowers";
import { degToRad } from "@/lib/geometry";

import { between } from "@/three/geometry/rng";

import { ball, emptyClump, whole, type SpeciesBuilder } from "./parts";

const TAU = Math.PI * 2;
const HALF = 0.5;
const GOLDEN_DEG = 137.508;
const SPEC = FLOWER_SPECIES.hydrangea;

/** A leafy mound with a few ball-shaped flower heads on top of it. */
export const hydrangeaClump: SpeciesBuilder = (random, color) => {
  const clump = emptyClump();
  const { shrub, balls } = SPEC;
  const middle = new Vector3(0, shrub.height * HALF, 0);
  clump.shrub.push(ball(middle, shrub.radius, shrub.height, shrub.color, shrub.shade));
  const count = whole(random, balls.count);
  const start = random() * TAU;
  for (let i = 0; i < count; i += 1) {
    const angle = start + i * degToRad(GOLDEN_DEG);
    const reach = shrub.radius * balls.ring * (HALF + random());
    const radius = between(random, balls.radius.min, balls.radius.max);
    const at = new Vector3(
      Math.cos(angle) * reach,
      shrub.height * balls.lift + radius * HALF,
      Math.sin(angle) * reach,
    );
    clump.blooms.push(ball(at, radius, radius * 2, color, balls.shade));
  }
  return clump;
};

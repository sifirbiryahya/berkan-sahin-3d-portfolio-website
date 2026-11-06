import { AO, type RoofAxis, type RoofKind } from "@/config/builders";
import type { Vec3 } from "@/lib/geometry";

import { contactAo, falloffLevels } from "@/three/geometry/ao";

/** What the occlusion of a house's walls depends on (all in the house's own frame, ground at y = 0). */
export interface HouseAoSpec {
  /** Height of the wall tops, where the eaves are. */
  wallTop: number;
  storeyHeight: number;
  /** Depth of the ground plan; the front wall is at z = depth / 2. */
  depth: number;
  /** How far the upper floor leans over the front (0 = it does not). */
  overhang: number;
  roofKind: RoofKind;
  /** Where the ridge runs: the eaves are on the sides across it. */
  ridgeAxis: RoofAxis;
}

const { foot, eave, jetty, sideNormal, epsilon, sliceSteps } = AO.house;

/** Does a wall facing `normal` stand under an eave (rather than under the gable of the roof)? */
function underEave(normal: Vec3, spec: HouseAoSpec): boolean {
  const facesX = Math.abs(normal.x) > sideNormal;
  const facesZ = Math.abs(normal.z) > sideNormal;
  if (spec.roofKind === "hip") return facesX || facesZ;
  return spec.ridgeAxis === "z" ? facesX : facesZ;
}

/**
 * Colour multiplier of a wall vertex: dark at the foot (where the ground bounces little light),
 * under the eaves, and on the ground floor wall below an overhanging upper floor.
 */
export function houseWallAo(position: Vec3, normal: Vec3, spec: HouseAoSpec): number {
  let factor = contactAo(position.y, foot.radius, foot.strength);
  if (position.y <= spec.wallTop + epsilon && underEave(normal, spec)) {
    factor *= contactAo(spec.wallTop - position.y, eave.radius, eave.strength);
  }
  const onLowerFront =
    spec.overhang > 0 &&
    normal.z > sideNormal &&
    position.z <= spec.depth / 2 + epsilon &&
    position.y <= spec.storeyHeight + epsilon;
  if (onLowerFront) {
    factor *= contactAo(spec.storeyHeight - position.y, jetty.radius, jetty.strength);
  }
  return factor;
}

/** The ground-level occlusion of the stone plinth and frames: only the foot of the wall matters. */
export function houseFootAo(position: Vec3): number {
  return contactAo(position.y, foot.radius, foot.strength);
}

/** Heights where the wall faces are cut so that the falloffs above have vertices to live on. */
export function houseAoLevels(spec: HouseAoSpec): number[] {
  const levels = [
    ...falloffLevels(0, foot.radius, sliceSteps, 1),
    ...falloffLevels(spec.wallTop, eave.radius, sliceSteps, -1),
  ];
  if (spec.overhang > 0) {
    levels.push(...falloffLevels(spec.storeyHeight, jetty.radius, sliceSteps, -1));
  }
  return levels;
}

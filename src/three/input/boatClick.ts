import { SEA_AREA } from "@/config/pier/boat";

import type { NavGrid } from "../navigation/grid";
import { isWalkable } from "../navigation/grid";
import type { GroundPoint } from "../navigation/shapes";

/**
 * Is a click on the ground, while the character drives the boat, a click on land (stage 12E)? The
 * pier's deck and head, the quay and the plaza are walkable cells of the world grid, and whatever
 * lies west of the sea the boat may drive on is the shore; such a click gets the character off the
 * boat and walks. Any other point is water (or the fog beyond the sea's edge): the boat drives there.
 */
export function isLandClick(grid: NavGrid, point: GroundPoint): boolean {
  return isWalkable(grid, point) || point.x < SEA_AREA.minX;
}

import {
  NAV,
  NAV_SOURCE,
  WALK_AREA,
  deriveNavObstacles,
  walkBounds,
  type NavSource,
  type UnionWalkArea,
  type WalkArea,
} from "@/config/navigation";

import type { NavGrid } from "./grid";
import { rasterize } from "./rasterize";

/**
 * The navigation grid of a world layout. Nothing here is typed in: the region and the obstacles come
 * from `config/navigation.ts`, which derives them from the house, fountain, pier and prop
 * placements and the district registry (docs/adr/0019). Move a house in `config/world.ts` and the next grid has the new footprint.
 */
export function buildWorldGrid(
  source: NavSource = NAV_SOURCE,
  area: WalkArea | UnionWalkArea = WALK_AREA,
): NavGrid {
  return rasterize(area, walkBounds(area), deriveNavObstacles(source), {
    cellSize: NAV.cellSizeM,
    clearance: NAV.agent.radiusM + NAV.agent.skinM,
  });
}

let worldGrid: NavGrid | undefined;

/** The grid of the real world, built once on first use (the layout is static). */
export function getWorldGrid(): NavGrid {
  worldGrid ??= buildWorldGrid();
  return worldGrid;
}

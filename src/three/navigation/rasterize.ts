import type { NavObstacle, WalkArea } from "@/config/navigation";

import { BLOCKED, cellCenterX, cellCenterZ, createGrid, type NavGrid } from "./grid";
import { keepLargestRegion } from "./regions";
import { distanceToNearest } from "./shapes";

export interface RasterizeOptions {
  cellSize: number;
  /** The body's half width plus its skin: the character's centre stays this far from every obstacle. */
  clearance: number;
}

/** Is a point outside the walkable region? (a disc cut off at `maxX`) */
export function isOutsideArea(area: WalkArea, x: number, z: number): boolean {
  return Math.hypot(x - area.center.x, z - area.center.z) > area.radius || x > area.maxX;
}

/**
 * Builds the grid for a region and its obstacles. A cell is blocked when its centre lies outside the
 * region or closer to an obstacle than `clearance` plus half a cell. The half cell makes the test
 * conservative: a straight line through free cells keeps at least `clearance - 0.42 * cellSize / 2`
 * (the cell's half diagonal less its half side) from every obstacle, which the character's body
 * radius is chosen to fit within. The agent therefore walks as a point on this grid. Free pockets
 * cut off from the main region are blocked as well (see `keepLargestRegion`).
 */
export function rasterize(
  area: WalkArea,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  obstacles: readonly NavObstacle[],
  options: RasterizeOptions,
): NavGrid {
  const grid = createGrid(bounds, options.cellSize);
  const margin = options.clearance + options.cellSize / 2;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const point = { x: cellCenterX(grid, col), z: cellCenterZ(grid, row) };
      if (isOutsideArea(area, point.x, point.z) || distanceToNearest(point, obstacles) < margin) {
        grid.blocked[row * grid.cols + col] = BLOCKED;
      }
    }
  }
  keepLargestRegion(grid);
  return grid;
}

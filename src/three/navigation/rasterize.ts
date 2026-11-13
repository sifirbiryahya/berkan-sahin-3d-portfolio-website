import { isRectArea, isUnionArea, type AnyWalkArea, type NavObstacle } from "@/config/navigation";

import { BLOCKED, cellCenterX, cellCenterZ, createGrid, type NavGrid } from "./grid";
import { keepLargestRegion } from "./regions";
import { distanceToObstacle } from "./shapes";

export interface RasterizeOptions {
  cellSize: number;
  /** The body's half width plus its skin: the character's centre stays this far from every obstacle. */
  clearance: number;
}

/**
 * Is a point outside the walkable region? (a disc cut off at `maxX`, the rectangle of a room, or
 * the outdoor union of the square's disc and the boxes of the paths and districts, docs/adr/0019)
 */
export function isOutsideArea(area: AnyWalkArea, x: number, z: number): boolean {
  if (isRectArea(area)) {
    return x < area.minX || x > area.maxX || z < area.minZ || z > area.maxZ;
  }
  if (isUnionArea(area)) {
    if (!isOutsideArea(area.disc, x, z)) return false;
    const coast = area.disc.maxX;
    return !area.boxes.some(
      (box) =>
        x >= box.minX &&
        x <= box.maxX &&
        z >= box.minZ &&
        z <= box.maxZ &&
        (box.overWater || x <= coast),
    );
  }
  return Math.hypot(x - area.center.x, z - area.center.z) > area.radius || x > area.maxX;
}

/** How far an obstacle reaches from its centre (a circle's radius, a rectangle's half diagonal). */
function reach(obstacle: NavObstacle): number {
  return obstacle.kind === "circle"
    ? obstacle.radius
    : Math.hypot(obstacle.width / 2, obstacle.depth / 2);
}

/**
 * Builds the grid for a region and its obstacles. A cell is blocked when its centre lies outside the
 * region or closer to an obstacle than `clearance` plus half a cell. The half cell makes the test
 * conservative: a straight line through free cells keeps at least `clearance - 0.42 * cellSize / 2`
 * (the cell's half diagonal less its half side) from every obstacle, which the character's body
 * radius is chosen to fit within. The agent therefore walks as a point on this grid. Free pockets
 * cut off from the main region are blocked as well (see `keepLargestRegion`).
 *
 * Every obstacle only looks at the cells around it (its box grown by the margin): with a few hundred
 * props in the square that is thousands of distance tests instead of millions.
 */
export function rasterize(
  area: AnyWalkArea,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  obstacles: readonly NavObstacle[],
  options: RasterizeOptions,
): NavGrid {
  const grid = createGrid(bounds, options.cellSize);
  const margin = options.clearance + options.cellSize / 2;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      if (isOutsideArea(area, cellCenterX(grid, col), cellCenterZ(grid, row))) {
        grid.blocked[row * grid.cols + col] = BLOCKED;
      }
    }
  }
  const point = { x: 0, z: 0 };
  for (const obstacle of obstacles) {
    const extent = reach(obstacle) + margin;
    const colFrom = Math.max(
      0,
      Math.floor((obstacle.center.x - extent - bounds.minX) / options.cellSize),
    );
    const colTo = Math.min(
      grid.cols - 1,
      Math.ceil((obstacle.center.x + extent - bounds.minX) / options.cellSize),
    );
    const rowFrom = Math.max(
      0,
      Math.floor((obstacle.center.z - extent - bounds.minZ) / options.cellSize),
    );
    const rowTo = Math.min(
      grid.rows - 1,
      Math.ceil((obstacle.center.z + extent - bounds.minZ) / options.cellSize),
    );
    for (let row = rowFrom; row <= rowTo; row += 1) {
      for (let col = colFrom; col <= colTo; col += 1) {
        point.x = cellCenterX(grid, col);
        point.z = cellCenterZ(grid, row);
        if (distanceToObstacle(point, obstacle) < margin) {
          grid.blocked[row * grid.cols + col] = BLOCKED;
        }
      }
    }
  }
  keepLargestRegion(grid);
  return grid;
}

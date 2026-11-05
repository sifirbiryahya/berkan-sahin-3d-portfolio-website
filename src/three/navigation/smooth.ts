import { colOf, isFree, rowOf, type NavGrid } from "./grid";
import type { GroundPoint } from "./shapes";

/** Two parameters closer than this hit a cell corner exactly (both axes cross at once). */
const CORNER_EPSILON = 1e-9;

/**
 * Can a body walk the straight line a -> b without touching a blocked cell? The line is walked cell
 * by cell (Amanatides & Woo); when it passes exactly through a corner, both cells beside the corner
 * are checked as well (a supercover traversal), so a line never slips between two diagonal blocks.
 */
export function hasLineOfSight(grid: NavGrid, a: GroundPoint, b: GroundPoint): boolean {
  const x0 = (a.x - grid.minX) / grid.cellSize;
  const z0 = (a.z - grid.minZ) / grid.cellSize;
  const dx = (b.x - grid.minX) / grid.cellSize - x0;
  const dz = (b.z - grid.minZ) / grid.cellSize - z0;

  let col = colOf(grid, a.x);
  let row = rowOf(grid, a.z);
  const endCol = colOf(grid, b.x);
  const endRow = rowOf(grid, b.z);
  if (!isFree(grid, col, row)) return false;

  const stepCol = Math.sign(dx);
  const stepRow = Math.sign(dz);
  const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const deltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
  let nextX = dx === 0 ? Infinity : (dx > 0 ? col + 1 - x0 : x0 - col) * deltaX;
  let nextZ = dz === 0 ? Infinity : (dz > 0 ? row + 1 - z0 : z0 - row) * deltaZ;

  // Every step enters a new cell towards the end cell; the bound only guards float edge cases.
  const maxSteps = Math.abs(endCol - col) + Math.abs(endRow - row) + 2;
  for (let step = 0; step < maxSteps && (col !== endCol || row !== endRow); step += 1) {
    if (Math.abs(nextX - nextZ) < CORNER_EPSILON) {
      if (!isFree(grid, col + stepCol, row) || !isFree(grid, col, row + stepRow)) return false;
      col += stepCol;
      row += stepRow;
      nextX += deltaX;
      nextZ += deltaZ;
    } else if (nextX < nextZ) {
      col += stepCol;
      nextX += deltaX;
    } else {
      row += stepRow;
      nextZ += deltaZ;
    }
    if (!isFree(grid, col, row)) return false;
  }
  return col === endCol && row === endRow;
}

/**
 * String pulling: from each point, jump to the farthest later point that is in line of sight and
 * drop everything between. Turns the staircase of a grid path into a few straight legs that hug the
 * obstacles' corners. The first and last points are kept.
 */
export function smoothPath(grid: NavGrid, points: readonly GroundPoint[]): GroundPoint[] {
  const first = points[0];
  if (first === undefined) return [];
  const result: GroundPoint[] = [first];
  let anchor = 0;
  while (anchor < points.length - 1) {
    let reach = anchor + 1;
    for (let candidate = points.length - 1; candidate > anchor + 1; candidate -= 1) {
      const from = points[anchor];
      const to = points[candidate];
      if (from && to && hasLineOfSight(grid, from, to)) {
        reach = candidate;
        break;
      }
    }
    const point = points[reach];
    if (point) result.push(point);
    anchor = reach;
  }
  return result;
}

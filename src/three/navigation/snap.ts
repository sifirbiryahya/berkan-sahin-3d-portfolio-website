import { cellCenterX, cellCenterZ, cellIndex, colOf, isFree, rowOf, type NavGrid } from "./grid";
import type { GroundPoint } from "./shapes";

export interface SnapResult {
  /** The point itself when it already lies in a free cell, otherwise the centre of the nearest one. */
  point: GroundPoint;
  /** Index of the free cell that holds `point`. */
  cell: number;
  /** True when the input was not walkable and `point` is a different place. */
  snapped: boolean;
}

/**
 * The nearest walkable place to a ground point (e.g. a click on a house or on the water). Searches
 * square rings of cells around the point's cell, nearest by straight distance to the cell centre,
 * and stops once no farther ring can hold a closer cell. Returns null only if nothing is free.
 */
export function nearestWalkable(grid: NavGrid, point: GroundPoint): SnapResult | null {
  const col = colOf(grid, point.x);
  const row = rowOf(grid, point.z);
  if (isFree(grid, col, row)) {
    return { point, cell: cellIndex(grid, col, row), snapped: false };
  }

  // A point off the grid is searched from the grid cell nearest to it.
  const originCol = Math.min(Math.max(col, 0), grid.cols - 1);
  const originRow = Math.min(Math.max(row, 0), grid.rows - 1);
  const maxRing = Math.max(grid.cols, grid.rows);

  let best: { col: number; row: number } | null = null;
  let bestDistance = Infinity;
  for (let ring = 0; ring <= maxRing; ring += 1) {
    // Any cell on this ring is at least (ring - 1) cells away from the point.
    if (best !== null && (ring - 1) * grid.cellSize > bestDistance) break;
    const minCol = originCol - ring;
    const maxCol = originCol + ring;
    const minRow = originRow - ring;
    const maxRowRing = originRow + ring;
    for (let r = minRow; r <= maxRowRing; r += 1) {
      const onEdgeRow = r === minRow || r === maxRowRing;
      // Interior rows of the ring only have their two end cells.
      const stride = onEdgeRow ? 1 : maxCol - minCol;
      for (let c = minCol; c <= maxCol; c += stride) {
        if (!isFree(grid, c, r)) continue;
        const distance = Math.hypot(point.x - cellCenterX(grid, c), point.z - cellCenterZ(grid, r));
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { col: c, row: r };
        }
      }
    }
  }
  if (best === null) return null;
  return {
    point: { x: cellCenterX(grid, best.col), z: cellCenterZ(grid, best.row) },
    cell: cellIndex(grid, best.col, best.row),
    snapped: true,
  };
}

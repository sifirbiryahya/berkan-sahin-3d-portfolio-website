import type { WalkBounds } from "@/config/navigation";

import type { GroundPoint } from "./shapes";

/**
 * The occupancy grid: the walkable region cut into square cells, each either free or blocked.
 * `blocked` is row-major (`index = row * cols + col`); row 0 / col 0 lie at (minX, minZ).
 */
export interface NavGrid {
  minX: number;
  minZ: number;
  cellSize: number;
  cols: number;
  rows: number;
  blocked: Uint8Array;
}

export const BLOCKED = 1;

const HALF_CELL = 0.5;

export function createGrid(bounds: WalkBounds, cellSize: number): NavGrid {
  const cols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cellSize));
  const rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cellSize));
  return {
    minX: bounds.minX,
    minZ: bounds.minZ,
    cellSize,
    cols,
    rows,
    blocked: new Uint8Array(cols * rows),
  };
}

export function cellIndex(grid: NavGrid, col: number, row: number): number {
  return row * grid.cols + col;
}

export function cellCol(grid: NavGrid, index: number): number {
  return index % grid.cols;
}

export function cellRow(grid: NavGrid, index: number): number {
  return Math.floor(index / grid.cols);
}

export function inBounds(grid: NavGrid, col: number, row: number): boolean {
  return col >= 0 && row >= 0 && col < grid.cols && row < grid.rows;
}

/** A cell outside the grid counts as blocked. */
export function isFree(grid: NavGrid, col: number, row: number): boolean {
  return inBounds(grid, col, row) && grid.blocked[cellIndex(grid, col, row)] !== BLOCKED;
}

/** Column of the cell that contains world x (may lie outside the grid). */
export function colOf(grid: NavGrid, x: number): number {
  return Math.floor((x - grid.minX) / grid.cellSize);
}

export function rowOf(grid: NavGrid, z: number): number {
  return Math.floor((z - grid.minZ) / grid.cellSize);
}

export function cellCenterX(grid: NavGrid, col: number): number {
  return grid.minX + (col + HALF_CELL) * grid.cellSize;
}

export function cellCenterZ(grid: NavGrid, row: number): number {
  return grid.minZ + (row + HALF_CELL) * grid.cellSize;
}

export function cellCenter(grid: NavGrid, index: number): GroundPoint {
  return {
    x: cellCenterX(grid, cellCol(grid, index)),
    z: cellCenterZ(grid, cellRow(grid, index)),
  };
}

/** Is the world point inside a free cell? */
export function isWalkable(grid: NavGrid, point: GroundPoint): boolean {
  return isFree(grid, colOf(grid, point.x), rowOf(grid, point.z));
}

import { cellCol, cellIndex, cellRow, isFree, type NavGrid } from "./grid";
import { MinHeap } from "./heap";

/** A route over grid cells (cell indices, start first). */
export interface CellPath {
  cells: number[];
  /** False when the goal cannot be reached: the path then ends at the closest reachable cell. */
  reachedGoal: boolean;
}

const DIAGONAL_COST = Math.SQRT2;
/**
 * Prefer, among equal f, the node nearer the goal: straighter paths and far fewer expansions. It
 * scales the estimate by (1 + this), so a path can be longer than the optimum by at most that
 * fraction (0.1 %), far below one cell.
 */
const TIE_BREAK = 1e-3;
const NO_PARENT = -1;

/** The 8 neighbours: [dCol, dRow, step cost]. Orthogonal first. */
const MOVES: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, DIAGONAL_COST],
  [1, -1, DIAGONAL_COST],
  [-1, 1, DIAGONAL_COST],
  [-1, -1, DIAGONAL_COST],
];

/** Octile distance: the exact cost on an empty 8-connected grid (admissible and consistent before the tie-break). */
export function octileDistance(dCol: number, dRow: number): number {
  const a = Math.abs(dCol);
  const b = Math.abs(dRow);
  return Math.max(a, b) + (DIAGONAL_COST - 1) * Math.min(a, b);
}

/**
 * A* over the grid's free cells. Moves are 8-connected; a diagonal step needs both orthogonal
 * neighbours free, so a path never cuts across an obstacle's corner. Returns null when the start or
 * the goal cell is blocked (the caller snaps points to free cells first). If the goal lies in a
 * separate pocket the search is exhausted and the route to the explored cell closest to the goal
 * comes back with `reachedGoal: false`.
 */
export function findCellPath(grid: NavGrid, start: number, goal: number): CellPath | null {
  const startCol = cellCol(grid, start);
  const startRow = cellRow(grid, start);
  const goalCol = cellCol(grid, goal);
  const goalRow = cellRow(grid, goal);
  if (!isFree(grid, startCol, startRow) || !isFree(grid, goalCol, goalRow)) return null;

  const total = grid.cols * grid.rows;
  const cost = new Float64Array(total).fill(Infinity);
  const parent = new Int32Array(total).fill(NO_PARENT);
  const closed = new Uint8Array(total);
  const open = new MinHeap();

  cost[start] = 0;
  open.push(start, 0);
  let closest = start;
  let closestEstimate = octileDistance(startCol - goalCol, startRow - goalRow);

  for (let node = open.pop(); node !== undefined; node = open.pop()) {
    if (closed[node] === 1) continue;
    closed[node] = 1;
    if (node === goal) return { cells: backtrack(parent, goal), reachedGoal: true };

    const col = cellCol(grid, node);
    const row = cellRow(grid, node);
    const estimate = octileDistance(col - goalCol, row - goalRow);
    if (estimate < closestEstimate) {
      closest = node;
      closestEstimate = estimate;
    }

    for (const [dCol, dRow, step] of MOVES) {
      const nextCol = col + dCol;
      const nextRow = row + dRow;
      if (!isFree(grid, nextCol, nextRow)) continue;
      // No squeezing between two diagonal obstacles, no cutting a corner.
      if (
        dCol !== 0 &&
        dRow !== 0 &&
        !(isFree(grid, col + dCol, row) && isFree(grid, col, row + dRow))
      ) {
        continue;
      }
      const next = cellIndex(grid, nextCol, nextRow);
      if (closed[next] === 1) continue;
      const nextCost = (cost[node] ?? Infinity) + step;
      if (nextCost >= (cost[next] ?? Infinity)) continue;
      cost[next] = nextCost;
      parent[next] = node;
      open.push(
        next,
        nextCost + octileDistance(nextCol - goalCol, nextRow - goalRow) * (1 + TIE_BREAK),
      );
    }
  }
  return { cells: backtrack(parent, closest), reachedGoal: false };
}

function backtrack(parent: Int32Array, end: number): number[] {
  const cells: number[] = [];
  for (let cell = end; cell !== NO_PARENT; cell = parent[cell] ?? NO_PARENT) cells.push(cell);
  return cells.reverse();
}

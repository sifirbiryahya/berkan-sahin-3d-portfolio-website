import { describe, expect, it } from "vitest";

import { STAMP_LIMIT, findCellPath, octileDistance, scratchFor } from "./astar";
import { cellCenter, cellIndex, isFree } from "./grid";
import { gridFromMap } from "./gridFixtures";

function pathLength(cells: number[], grid: ReturnType<typeof gridFromMap>): number {
  let length = 0;
  for (let i = 1; i < cells.length; i += 1) {
    const a = cellCenter(grid, cells[i - 1] ?? 0);
    const b = cellCenter(grid, cells[i] ?? 0);
    length += Math.hypot(a.x - b.x, a.z - b.z);
  }
  return length;
}

describe("octileDistance", () => {
  it("is the exact cost on an empty grid", () => {
    expect(octileDistance(5, 0)).toBe(5);
    expect(octileDistance(3, 3)).toBeCloseTo(3 * Math.SQRT2);
    expect(octileDistance(-4, 1)).toBeCloseTo(3 + Math.SQRT2);
  });
});

describe("findCellPath", () => {
  it("walks straight when nothing is in the way", () => {
    const grid = gridFromMap(["......", "......", "......"]);
    const result = findCellPath(grid, cellIndex(grid, 0, 1), cellIndex(grid, 5, 1));
    expect(result?.reachedGoal).toBe(true);
    expect(result?.cells).toHaveLength(6);
    expect(pathLength(result?.cells ?? [], grid)).toBeCloseTo(5);
  });

  it("returns just the start when start and goal are the same cell", () => {
    const grid = gridFromMap(["..."]);
    const cell = cellIndex(grid, 1, 0);
    expect(findCellPath(grid, cell, cell)).toEqual({ cells: [cell], reachedGoal: true });
  });

  it("finds the shortest route around a wall, using diagonals", () => {
    const grid = gridFromMap([".......", "...#...", "...#...", "...#...", "......."]);
    const result = findCellPath(grid, cellIndex(grid, 0, 2), cellIndex(grid, 6, 2));
    expect(result?.reachedGoal).toBe(true);
    for (const cell of result?.cells ?? []) {
      expect(isFree(grid, cell % grid.cols, Math.floor(cell / grid.cols))).toBe(true);
    }
    // Two diagonals up to the gap in row 0, one step in, one step out, two diagonals back down.
    expect(pathLength(result?.cells ?? [], grid)).toBeCloseTo(4 * Math.SQRT2 + 2);
  });

  it("does not cut across the corner of an obstacle", () => {
    // Cell (0,0) is closed in by (1,0) and (0,1): the diagonal to (1,1) would squeeze between them.
    const grid = gridFromMap([".#.", "#..", "..."]);
    const start = cellIndex(grid, 0, 0);
    const result = findCellPath(grid, start, cellIndex(grid, 2, 2));
    expect(result).toEqual({ cells: [start], reachedGoal: false });
  });

  it("returns null when the start or the goal is blocked", () => {
    const grid = gridFromMap([".#."]);
    expect(findCellPath(grid, cellIndex(grid, 1, 0), cellIndex(grid, 2, 0))).toBeNull();
    expect(findCellPath(grid, cellIndex(grid, 0, 0), cellIndex(grid, 1, 0))).toBeNull();
  });

  it("ends at the closest reachable cell when the goal is cut off", () => {
    const grid = gridFromMap(["..#..", "..#..", "..#.."]);
    const result = findCellPath(grid, cellIndex(grid, 0, 1), cellIndex(grid, 4, 1));
    expect(result?.reachedGoal).toBe(false);
    const end = result?.cells[result.cells.length - 1] ?? -1;
    // Column 1 touches the wall: the nearest reachable cells to the goal.
    expect(end % grid.cols).toBe(1);
  });

  it("is the same length both ways (costs are symmetric)", () => {
    const grid = gridFromMap([
      "..........",
      ".####.....",
      ".#..#.###.",
      ".#..#.#...",
      "......#.#.",
    ]);
    const a = cellIndex(grid, 0, 0);
    const b = cellIndex(grid, 9, 4);
    const forward = findCellPath(grid, a, b);
    const backward = findCellPath(grid, b, a);
    expect(forward?.reachedGoal).toBe(true);
    expect(pathLength(forward?.cells ?? [], grid)).toBeCloseTo(
      pathLength(backward?.cells ?? [], grid),
    );
  });
});

describe("the reused search arrays (docs/adr/0019)", () => {
  it("restart their stamps before they overflow and still find the same path", () => {
    const grid = gridFromMap(["....", ".##.", "...."]);
    const start = cellIndex(grid, 0, 0);
    const goal = cellIndex(grid, 3, 2);
    const before = findCellPath(grid, start, goal);
    const scratch = scratchFor(grid);
    scratch.search = STAMP_LIMIT - 1;
    expect(findCellPath(grid, start, goal)).toEqual(before);
    expect(scratch.search).toBe(1);
    expect(findCellPath(grid, start, goal)).toEqual(before);
  });
});

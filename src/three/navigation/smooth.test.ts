import { describe, expect, it } from "vitest";

import { findCellPath } from "./astar";
import { cellCenter, cellIndex } from "./grid";
import { gridFromMap } from "./gridFixtures";
import { hasLineOfSight, smoothPath } from "./smooth";

describe("hasLineOfSight", () => {
  const grid = gridFromMap(["......", "..#...", "..#...", "......"]);

  it("sees along open lines, including inside one cell", () => {
    expect(hasLineOfSight(grid, { x: 0.5, z: 0.5 }, { x: 5.5, z: 0.5 })).toBe(true);
    expect(hasLineOfSight(grid, { x: 0.2, z: 0.2 }, { x: 0.8, z: 0.8 })).toBe(true);
    expect(hasLineOfSight(grid, { x: 0.5, z: 3.5 }, { x: 5.5, z: 3.5 })).toBe(true);
  });

  it("is blocked by a wall in either direction", () => {
    expect(hasLineOfSight(grid, { x: 0.5, z: 1.5 }, { x: 5.5, z: 1.5 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 5.5, z: 1.5 }, { x: 0.5, z: 1.5 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 1.5, z: 0.5 }, { x: 3.5, z: 2.5 })).toBe(false);
  });

  it("does not pass through the gap between two diagonal blocks", () => {
    const diagonal = gridFromMap([".#", "#."]);
    expect(hasLineOfSight(diagonal, { x: 0.5, z: 0.5 }, { x: 1.5, z: 1.5 })).toBe(false);
    expect(hasLineOfSight(diagonal, { x: 1.0, z: 0.0 }, { x: 0.0, z: 1.0 })).toBe(false);
  });

  it("rejects a start in a blocked cell and an end outside the grid", () => {
    expect(hasLineOfSight(grid, { x: 2.5, z: 1.5 }, { x: 4.5, z: 1.5 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 0.5, z: 0.5 }, { x: 9.5, z: 0.5 })).toBe(false);
  });

  it("handles vertical lines and lines running up and left", () => {
    expect(hasLineOfSight(grid, { x: 0.5, z: 0.5 }, { x: 0.5, z: 3.5 })).toBe(true);
    expect(hasLineOfSight(grid, { x: 5.5, z: 3.5 }, { x: 3.5, z: 1.5 })).toBe(true);
    expect(hasLineOfSight(grid, { x: 3.5, z: 3.5 }, { x: 3.5, z: 0.5 })).toBe(true);
  });
});

describe("smoothPath", () => {
  it("returns an empty path for no points and keeps a single point", () => {
    const grid = gridFromMap(["..."]);
    expect(smoothPath(grid, [])).toEqual([]);
    expect(smoothPath(grid, [{ x: 0.5, z: 0.5 }])).toEqual([{ x: 0.5, z: 0.5 }]);
  });

  it("turns a staircase of cells into one straight leg when the way is open", () => {
    const grid = gridFromMap(["........", "........", "........", "........"]);
    const staircase = [
      { x: 0.5, z: 0.5 },
      { x: 1.5, z: 0.5 },
      { x: 2.5, z: 1.5 },
      { x: 3.5, z: 1.5 },
      { x: 4.5, z: 2.5 },
      { x: 5.5, z: 2.5 },
    ];
    expect(smoothPath(grid, staircase)).toEqual([staircase[0], staircase[5]]);
  });

  it("bends only at the corners of obstacles and every leg stays in free cells", () => {
    const grid = gridFromMap([
      "..........",
      "..........",
      "....####..",
      "....####..",
      "..........",
    ]);
    const cells = findCellPath(grid, cellIndex(grid, 0, 3), cellIndex(grid, 9, 3));
    const raw = (cells?.cells ?? []).map((cell) => cellCenter(grid, cell));
    const smooth = smoothPath(grid, raw);
    expect(smooth.length).toBeGreaterThanOrEqual(3);
    expect(smooth.length).toBeLessThan(raw.length);
    expect(smooth[0]).toEqual(raw[0]);
    expect(smooth[smooth.length - 1]).toEqual(raw[raw.length - 1]);
    for (let i = 1; i < smooth.length; i += 1) {
      const a = smooth[i - 1];
      const b = smooth[i];
      expect(a && b && hasLineOfSight(grid, a, b)).toBe(true);
    }
  });
});

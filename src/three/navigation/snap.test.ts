import { describe, expect, it } from "vitest";

import { isWalkable } from "./grid";
import { gridFromMap } from "./gridFixtures";
import { nearestWalkable } from "./snap";

const OPEN_WITH_BLOCK = [
  "............",
  "............",
  "....####....",
  "....####....",
  "............",
  "............",
];

describe("nearestWalkable", () => {
  const grid = gridFromMap(OPEN_WITH_BLOCK);

  it("keeps a walkable point exactly where it is", () => {
    const point = { x: 1.25, z: 4.75 };
    const result = nearestWalkable(grid, point);
    expect(result?.snapped).toBe(false);
    expect(result?.point).toBe(point);
  });

  it("moves a point inside a block to the nearest free cell centre", () => {
    const result = nearestWalkable(grid, { x: 4.2, z: 2.4 }); // inside the block, near its west face
    expect(result?.snapped).toBe(true);
    expect(result?.point).toEqual({ x: 3.5, z: 2.5 });
    expect(isWalkable(grid, result?.point ?? { x: 0, z: 0 })).toBe(true);
  });

  it("picks the straight-line nearest cell, not the nearest ring step", () => {
    const result = nearestWalkable(grid, { x: 7.9, z: 3.9 }); // east face of the block, low
    expect(result?.point).toEqual({ x: 8.5, z: 3.5 });
  });

  it("moves a point outside the grid onto the grid", () => {
    const result = nearestWalkable(grid, { x: -20, z: 3.5 });
    expect(result?.snapped).toBe(true);
    expect(result?.point.x).toBeCloseTo(0.5);
    expect(result?.point.z).toBeCloseTo(3.5);
  });

  it("returns null when nothing is free", () => {
    expect(nearestWalkable(gridFromMap(["##", "##"]), { x: 1, z: 1 })).toBeNull();
  });
});

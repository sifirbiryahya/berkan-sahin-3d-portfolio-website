import { describe, expect, it } from "vitest";

import type { NavObstacle, WalkArea } from "@/config/navigation";

import { isWalkable } from "./grid";
import { isOutsideArea, rasterize } from "./rasterize";

const AREA: WalkArea = { center: { x: 5, y: 0, z: 5 }, radius: 4, maxX: 8 };
const BOUNDS = { minX: 1, maxX: 9, minZ: 1, maxZ: 9 };

describe("isOutsideArea", () => {
  it("is outside beyond the radius or beyond maxX", () => {
    expect(isOutsideArea(AREA, 5, 5)).toBe(false);
    expect(isOutsideArea(AREA, 5, 8.9)).toBe(false);
    expect(isOutsideArea(AREA, 5, 9.1)).toBe(true);
    expect(isOutsideArea(AREA, 8.5, 5)).toBe(true);
  });
});

describe("rasterize", () => {
  const wall: NavObstacle = {
    kind: "rect",
    id: "wall",
    center: { x: 5, y: 0, z: 5 },
    yawDeg: 0,
    width: 2,
    depth: 2,
  };

  it("blocks the cells outside the area and near the obstacle, frees the rest", () => {
    const grid = rasterize(AREA, BOUNDS, [wall], { cellSize: 0.5, clearance: 0.5 });
    expect(isWalkable(grid, { x: 5, z: 5 })).toBe(false);
    expect(isWalkable(grid, { x: 5, z: 6.4 })).toBe(false); // 0.4 m from the wall: too close
    expect(isWalkable(grid, { x: 5, z: 7.2 })).toBe(true); // 1.2 m from the wall
    expect(isWalkable(grid, { x: 1.2, z: 1.2 })).toBe(false); // the disc's corner is outside
    expect(isWalkable(grid, { x: 8.7, z: 5 })).toBe(false); // beyond maxX
  });

  it("widens the blocked zone with the clearance", () => {
    const tight = rasterize(AREA, BOUNDS, [wall], { cellSize: 0.5, clearance: 0.2 });
    const wide = rasterize(AREA, BOUNDS, [wall], { cellSize: 0.5, clearance: 1.2 });
    const count = (blocked: Uint8Array) => blocked.reduce((sum, flag) => sum + flag, 0);
    expect(count(wide.blocked)).toBeGreaterThan(count(tight.blocked));
  });

  it("works with no obstacles", () => {
    const grid = rasterize(AREA, BOUNDS, [], { cellSize: 0.5, clearance: 0.5 });
    expect(isWalkable(grid, { x: 5, z: 5 })).toBe(true);
  });
});

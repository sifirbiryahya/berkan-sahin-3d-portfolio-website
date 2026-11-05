import { describe, expect, it } from "vitest";

import { colOf, isWalkable, rowOf } from "./grid";
import { gridFromMap } from "./gridFixtures";
import { planRoute } from "./planner";
import { nearestWalkable } from "./snap";
import { hasLineOfSight } from "./smooth";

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

describe("planRoute", () => {
  const grid = gridFromMap(OPEN_WITH_BLOCK);

  it("goes straight to a clear target, from the exact start to the exact click", () => {
    const from = { x: 0.3, z: 0.4 };
    const to = { x: 10.7, z: 0.9 };
    const route = planRoute(grid, from, to);
    expect(route?.waypoints).toEqual([from, to]);
    expect(route?.target).toBe(to);
    expect(route?.exact).toBe(true);
  });

  it("walks around an obstacle with straight legs in free cells", () => {
    const route = planRoute(grid, { x: 1.5, z: 2.5 }, { x: 10.5, z: 2.5 });
    expect(route?.exact).toBe(true);
    const points = route?.waypoints ?? [];
    expect(points.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1];
      const b = points[i];
      expect(a && b && hasLineOfSight(grid, a, b)).toBe(true);
    }
  });

  it("redirects a click on an obstacle to the nearest free place and reports it", () => {
    const route = planRoute(grid, { x: 1.5, z: 2.5 }, { x: 5.5, z: 2.6 });
    expect(route?.exact).toBe(false);
    const target = route?.target ?? { x: 0, z: 0 };
    expect(isWalkable(grid, target)).toBe(true);
    expect(
      colOf(grid, target.x) < 4 || colOf(grid, target.x) > 7 || rowOf(grid, target.z) < 2,
    ).toBe(true);
  });

  it("starts from a blocked position by first leaving it", () => {
    const route = planRoute(grid, { x: 5.5, z: 2.5 }, { x: 1.5, z: 5.5 });
    expect(route?.waypoints[0]).toEqual({ x: 5.5, z: 2.5 });
    expect(route?.waypoints.length).toBeGreaterThanOrEqual(2);
    expect(isWalkable(grid, route?.waypoints[1] ?? { x: 5.5, z: 2.5 })).toBe(true);
  });

  it("gives two equal points when the click is on the spot the character stands", () => {
    const here = { x: 2.5, z: 0.5 };
    const route = planRoute(grid, here, here);
    expect(route?.waypoints).toHaveLength(2);
    expect(route?.target).toEqual(here);
  });

  it("ends at the closest reachable place when the target is walled off", () => {
    const walled = gridFromMap(["..#..", "..#..", "..#.."]);
    const route = planRoute(walled, { x: 0.5, z: 1.5 }, { x: 4.5, z: 1.5 });
    expect(route?.exact).toBe(false);
    expect(route?.target.x).toBeLessThan(2);
  });

  it("returns null when there is no free cell", () => {
    expect(planRoute(gridFromMap(["##"]), { x: 0.5, z: 0.5 }, { x: 1.5, z: 0.5 })).toBeNull();
  });
});

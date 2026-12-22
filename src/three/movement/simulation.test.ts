import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { NAV, NAV_OBSTACLES, WALK_AREA } from "@/config/navigation";
import { SPAWN_POINT, WORLD_HOUSE_LIST } from "@/config/world";

import { between, mulberry32 } from "../geometry/rng";
import { cellCenter, cellIndex, isFree } from "../navigation/grid";
import { planRoute } from "../navigation/planner";
import { isOutsideArea } from "../navigation/rasterize";
import { distanceToNearest, type GroundPoint } from "../navigation/shapes";
import { getWorldGrid } from "../navigation/worldGrid";
import { createFollower, startPath, stepFollower } from "./follower";

/**
 * The pure pieces together on the real world: plan with the real grid, walk with the real
 * movement, and check with geometry that does not use the grid (exact distances to the obstacle
 * shapes) that the body never touches anything and never gets stuck.
 */
const grid = getWorldGrid();
const PAIRS = 120;
const TOLERANCE_M = 1e-6;
/** A walk may take at most this many times the time the top speed alone would need, plus a margin. */
const TIME_FACTOR = 1.6;
const TIME_MARGIN_S = 3;

function randomFreePoint(random: () => number): GroundPoint {
  for (;;) {
    const col = Math.floor(random() * grid.cols);
    const row = Math.floor(random() * grid.rows);
    if (isFree(grid, col, row)) return cellCenter(grid, cellIndex(grid, col, row));
  }
}

function randomClick(random: () => number): GroundPoint {
  // Anywhere in the walk area's bounding square: houses, water and the lawn's edge included.
  return {
    x: between(random, grid.minX, grid.minX + grid.cols * grid.cellSize),
    z: between(random, grid.minZ, grid.minZ + grid.rows * grid.cellSize),
  };
}

/** Inside the walkable region, or less than one cell away from it (a click point may stick out). */
function nearWalkArea(point: GroundPoint): boolean {
  const reach = NAV.cellSizeM;
  return [-reach, 0, reach].some((dx) =>
    [-reach, 0, reach].some((dz) => !isOutsideArea(WALK_AREA, point.x + dx, point.z + dz)),
  );
}

function legLength(points: readonly GroundPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b) total += Math.hypot(a.x - b.x, a.z - b.z);
  }
  return total;
}

function walkAndCheck(from: GroundPoint, click: GroundPoint, yaw: number, hz: number): void {
  const route = planRoute(grid, from, click);
  expect(route).not.toBeNull();
  if (route === null) return;

  const state = createFollower(from.x, from.z, yaw);
  startPath(state, route.waypoints);
  const dt = 1 / hz;
  const limit =
    (legLength(route.waypoints) / CHARACTER.motion.maxSpeedMps) * TIME_FACTOR + TIME_MARGIN_S;

  // Clear of every obstacle by the body's radius, and inside the walkable region (the exact click
  // point may stick out of the area by less than one cell) at every step; checked once at the end.
  let closest = Infinity;
  let stepsOutside = 0;
  let time = 0;
  while (state.moving) {
    stepFollower(state, dt);
    time += dt;
    closest = Math.min(closest, distanceToNearest(state, NAV_OBSTACLES));
    if (!nearWalkArea(state)) stepsOutside += 1;
    if (time > limit)
      throw new Error(`stuck: ${time.toFixed(1)} s for ${legLength(route.waypoints).toFixed(1)} m`);
  }
  expect(closest).toBeGreaterThanOrEqual(NAV.agent.radiusM);
  expect(stepsOutside).toBe(0);
  expect(state.x).toBeCloseTo(route.target.x, 9);
  expect(state.z).toBeCloseTo(route.target.z, 9);
  expect(state.speed).toBe(0);
}

describe("walking the real square", () => {
  it(`reaches the target without touching anything: ${PAIRS} random walks at 60 Hz`, () => {
    const random = mulberry32(2026);
    for (let i = 0; i < PAIRS; i += 1) {
      walkAndCheck(randomFreePoint(random), randomClick(random), between(random, -3, 3), 60);
    }
  });

  it("does the same at 30 Hz, where each step is long", () => {
    const random = mulberry32(7);
    for (let i = 0; i < PAIRS / 2; i += 1) {
      walkAndCheck(randomFreePoint(random), randomClick(random), between(random, -3, 3), 30);
    }
  });

  it("walks from the spawn point to every door and back around the fountain", () => {
    for (const house of WORLD_HOUSE_LIST) {
      walkAndCheck(SPAWN_POINT, house.doorApproachPoint, 0, 60);
      walkAndCheck(house.doorApproachPoint, SPAWN_POINT, 1, 60);
    }
  });

  it("walks around a house when the click lies behind it (the straight line is blocked)", () => {
    const about = WORLD_HOUSE_LIST.find((house) => house.id === "about");
    if (!about) throw new Error("no about house");
    const front = about.doorApproachPoint;
    const behind = { x: about.position.x, z: about.position.z - about.footprint.depth / 2 - 3 };
    const route = planRoute(grid, front, behind);
    expect(route?.exact).toBe(true);
    // More than one straight leg, and longer than the straight line through the house.
    expect(route?.waypoints.length).toBeGreaterThan(2);
    expect(legLength(route?.waypoints ?? [])).toBeGreaterThan(
      Math.hypot(front.x - behind.x, front.z - behind.z),
    );
    walkAndCheck(front, behind, 0, 60);
  });

  it("turns around cleanly when a new click changes the walk mid-stride", () => {
    const random = mulberry32(99);
    const dt = 1 / 60;
    for (let i = 0; i < 40; i += 1) {
      const start = randomFreePoint(random);
      const state = createFollower(start.x, start.z, 0);
      const first = planRoute(grid, start, randomClick(random));
      if (first === null) throw new Error("no route");
      startPath(state, first.waypoints);
      const steps = Math.floor(between(random, 5, 90));
      for (let s = 0; s < steps && state.moving; s += 1) stepFollower(state, dt);

      const there = { x: state.x, z: state.z };
      const second = planRoute(grid, there, randomClick(random));
      if (second === null) throw new Error("no second route");
      startPath(state, second.waypoints);
      let previous = there;
      let longestStep = 0;
      let closest = Infinity;
      while (state.moving) {
        stepFollower(state, dt);
        const step = Math.hypot(state.x - previous.x, state.z - previous.z);
        longestStep = Math.max(longestStep, step);
        closest = Math.min(closest, distanceToNearest(state, NAV_OBSTACLES));
        previous = { x: state.x, z: state.z };
      }
      // No jump: never more than one step at the top (running) speed.
      expect(longestStep).toBeLessThanOrEqual(CHARACTER.motion.run.speedMps * dt + TOLERANCE_M);
      expect(closest).toBeGreaterThanOrEqual(NAV.agent.radiusM);
      expect(state.x).toBeCloseTo(second.target.x, 9);
    }
  });
});

import { describe, expect, it } from "vitest";

import {
  NAV,
  NAV_OBSTACLES,
  NAV_SOURCE,
  PLAZA_WALK_AREA,
  type NavSource,
} from "@/config/navigation";
import { DISTRICT_LIST, OPEN_DISTRICTS, TRUNK_PATHS, gatePose, mainGate } from "@/config/districts";
import { PIER } from "@/config/scenery";
import { FOUNTAIN, SPAWN_POINT, WORLD_HOUSE_LIST, COAST_X } from "@/config/world";

import { cellIndex, isWalkable, rowOf, colOf, cellCol, cellRow, isFree } from "./grid";
import { planRoute } from "./planner";
import { distanceToNearest } from "./shapes";
import { buildWorldGrid, getWorldGrid } from "./worldGrid";

const grid = getWorldGrid();

function reachableCells(start: { x: number; z: number }): number {
  const seen = new Uint8Array(grid.cols * grid.rows);
  const stack = [cellIndex(grid, colOf(grid, start.x), rowOf(grid, start.z))];
  let count = 0;
  for (let cell = stack.pop(); cell !== undefined; cell = stack.pop()) {
    if (seen[cell] === 1) continue;
    seen[cell] = 1;
    count += 1;
    const col = cellCol(grid, cell);
    const row = cellRow(grid, cell);
    for (const [dCol, dRow] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      if (isFree(grid, col + dCol, row + dRow)) stack.push(cellIndex(grid, col + dCol, row + dRow));
    }
  }
  return count;
}

/** Metres of quay (north to south, around z = 0) the shore test looks along. */
const QUAY_SCAN = 40;
/** A point on the quay that stays open, and how far from the edge the second check stands. */
const QUAY_CLEAR_Z = 3;
const QUAY_CLEAR_INSET = 1;

describe("the grid of the real world", () => {
  it("has a bounded cell count (a search stays cheap)", () => {
    // The square, the paths and the open districts (docs/adr/0019): about 150 by 140 m with the fun fair (12F).
    expect(grid.cols * grid.rows).toBeLessThan(200_000);
    expect(grid.cellSize).toBe(NAV.cellSizeM);
  });

  it("blocks the fountain, every house and the pier, and frees the open plaza", () => {
    expect(isWalkable(grid, FOUNTAIN.position)).toBe(false);
    for (const house of WORLD_HOUSE_LIST) expect(isWalkable(grid, house.position)).toBe(false);
    expect(isWalkable(grid, { x: (PIER.startX + PIER.endX) / 2, z: PIER.z })).toBe(false);
    expect(isWalkable(grid, SPAWN_POINT)).toBe(true);
    // Open plaza between the spawn point and the flower beds of the foreground.
    expect(isWalkable(grid, { x: 1, z: 9 })).toBe(true);
  });

  it("keeps the character off the quay and out of the water", () => {
    expect(isWalkable(grid, { x: COAST_X - 0.5, z: -8 })).toBe(false);
    expect(isWalkable(grid, { x: COAST_X + 5, z: -8 })).toBe(false);
    // Right up to the shore margin the character may walk (somewhere along the quay: the dressing of
    // the square stands in places, so the test does not name one point).
    const shore = PLAZA_WALK_AREA.maxX - NAV.cellSizeM * 2;
    const quaySide = Array.from({ length: QUAY_SCAN }, (_, i) => i - QUAY_SCAN / 2);
    expect(quaySide.some((z) => isWalkable(grid, { x: shore, z }))).toBe(true);
    // And one known stretch of it, so the scan above cannot pass on a stray gap while the rest of
    // the quay is shut. If the dressing of the square ever stands on this strip, move the point.
    expect(isWalkable(grid, { x: shore, z: QUAY_CLEAR_Z })).toBe(true);
    expect(isWalkable(grid, { x: shore - QUAY_CLEAR_INSET, z: QUAY_CLEAR_Z })).toBe(true);
    // Beyond the square's rim, off the path to the promenade, is lawn.
    expect(isWalkable(grid, { x: 8, z: PLAZA_WALK_AREA.radius + 2 })).toBe(false);
  });

  it("frees the spawn point and every door approach point, and joins them", () => {
    for (const house of WORLD_HOUSE_LIST) {
      expect(isWalkable(grid, house.doorApproachPoint), house.id).toBe(true);
      const route = planRoute(grid, SPAWN_POINT, house.doorApproachPoint);
      expect(route?.exact, house.id).toBe(true);
    }
  });

  it("has no walled-off pocket: every free cell can be reached from the spawn point", () => {
    let free = 0;
    for (const flag of grid.blocked) if (flag === 0) free += 1;
    expect(reachableCells(SPAWN_POINT)).toBe(free);
  });

  it("keeps the whole free area at least the body radius from every obstacle", () => {
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.cols; col += 1) {
        if (!isFree(grid, col, row)) continue;
        const point = {
          x: grid.minX + (col + 0.5) * grid.cellSize,
          z: grid.minZ + (row + 0.5) * grid.cellSize,
        };
        expect(distanceToNearest(point, NAV_OBSTACLES)).toBeGreaterThanOrEqual(NAV.agent.radiusM);
      }
    }
  });
});

describe("the districts on the grid (docs/adr/0019)", () => {
  it("reaches every gate of every open district from the spawn point", () => {
    for (const district of OPEN_DISTRICTS) {
      for (const gate of district.gates) {
        const { approach } = gatePose(district, gate);
        expect(isWalkable(grid, approach), `${district.id}:${gate.id}`).toBe(true);
        const route = planRoute(grid, SPAWN_POINT, approach);
        expect(route?.exact, `${district.id}:${gate.id}`).toBe(true);
      }
      // And the place a walk "to the district" ends.
      expect(planRoute(grid, SPAWN_POINT, district.arrival)?.exact, district.id).toBe(true);
    }
  });

  it("keeps the middle of every trunk path free from end to end", () => {
    // Nothing of the square's dressing stands in a path's mouth: a key walk straight down it works.
    for (const path of TRUNK_PATHS) {
      const { minX, maxX, minZ, maxZ } = path.box;
      const alongX = maxX - minX > maxZ - minZ;
      const steps = Math.ceil(Math.max(maxX - minX, maxZ - minZ) / NAV.cellSizeM);
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const point = alongX
          ? { x: minX + (maxX - minX) * t, z: (minZ + maxZ) / 2 }
          : { x: (minX + maxX) / 2, z: minZ + (maxZ - minZ) * t };
        expect(isWalkable(grid, point), `${path.id} at ${point.x}, ${point.z}`).toBe(true);
      }
    }
  });

  it("keeps the character's body clear of the gate posts", () => {
    for (const district of OPEN_DISTRICTS) {
      for (const gate of district.gates) {
        const { point } = gatePose(district, gate);
        const alongX = gate.side === "north" || gate.side === "south";
        // At the gap's edge (where the post stands) less the body's radius: still blocked.
        const edge = gate.width / 2 - NAV.agent.radiusM + NAV.cellSizeM / 2;
        for (const sign of [-1, 1]) {
          const at = alongX
            ? { x: point.x + sign * edge, z: point.z }
            : { x: point.x, z: point.z + sign * edge };
          expect(isWalkable(grid, at), `${district.id}:${gate.id}`).toBe(false);
        }
        expect(isWalkable(grid, point), `${district.id}:${gate.id}`).toBe(true);
      }
    }
  });

  it("keeps the reserved districts shut", () => {
    for (const district of DISTRICT_LIST.filter((d) => !d.open)) {
      expect(isWalkable(grid, mainGate(district).approach), district.id).toBe(false);
    }
  });

  it("plans the longest walk (spawn to the park) quickly", () => {
    const park = OPEN_DISTRICTS.find((district) => district.id === "park");
    if (!park) throw new Error("the park is open in stage 12A");
    const goal = mainGate(park).approach;
    planRoute(grid, SPAWN_POINT, goal); // warm up (the search arrays are made once per grid)
    const started = performance.now();
    const route = planRoute(grid, SPAWN_POINT, goal);
    const ms = performance.now() - started;
    expect(route?.exact).toBe(true);
    // Generous for a slow CI machine; typically a few milliseconds.
    expect(ms).toBeLessThan(150);
  });

  it("gives the same route on a repeated search (the reused arrays carry nothing over)", () => {
    const [district] = OPEN_DISTRICTS;
    if (!district) throw new Error("no open district");
    const goal = mainGate(district).approach;
    const first = planRoute(grid, SPAWN_POINT, goal);
    planRoute(grid, { x: -10, z: 3 }, { x: 10, z: 3 });
    expect(planRoute(grid, SPAWN_POINT, goal)).toEqual(first);
  });
});

describe("a changed layout changes the grid by itself", () => {
  it("opens the old footprint of a moved house and closes the new one", () => {
    const cv = WORLD_HOUSE_LIST.find((house) => house.id === "cv");
    if (!cv) throw new Error("no cv house");
    const oldCentre = cv.position;
    // The spawn point is open ground by contract (the dressing of the square keeps clear of it).
    const target = SPAWN_POINT;
    const moved: NavSource = {
      ...NAV_SOURCE,
      base: NAV_SOURCE.base.map((obstacle) =>
        obstacle.id === "house:cv" ? { ...obstacle, center: target } : obstacle,
      ),
    };
    const after = buildWorldGrid(moved);
    expect(isWalkable(grid, oldCentre)).toBe(false);
    expect(isWalkable(after, oldCentre)).toBe(true);
    expect(isWalkable(grid, target)).toBe(true);
    expect(isWalkable(after, target)).toBe(false);
  });

  it("closes the spawn point when the fountain grows", () => {
    const bigger: NavSource = {
      ...NAV_SOURCE,
      base: NAV_SOURCE.base.map((obstacle) =>
        obstacle.kind === "circle" && obstacle.id === "fountain"
          ? // A metre past the spawn point, whatever the layout.
            { ...obstacle, radius: Math.hypot(SPAWN_POINT.x, SPAWN_POINT.z) + 1 }
          : obstacle,
      ),
    };
    const after = buildWorldGrid(bigger);
    expect(isWalkable(grid, SPAWN_POINT)).toBe(true);
    expect(isWalkable(after, SPAWN_POINT)).toBe(false);
  });
});

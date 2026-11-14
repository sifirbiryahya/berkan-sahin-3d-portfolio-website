import { describe, expect, it } from "vitest";

import {
  DISTRICTS,
  boxContains,
  distanceToBox,
  mainGate,
  type GroundBox,
} from "@/config/districts";
import {
  PAD_OF_ITEM,
  PARK_APPARATUS,
  PARK_BENCHES,
  PARK_BOUNDS,
  PARK_EDGE_MARGIN_M,
  PARK_PADS,
  PARK_PATHS,
  parkObstacles,
  type ParkObstacle,
} from "@/config/park";
import { PROP_CLEARANCE } from "@/config/props";
import { SEATING } from "@/config/squareLife";
import { PLAZA, SPAWN_POINT } from "@/config/world";
import { degToRad } from "@/lib/geometry";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";

import { createSquareLife } from "../../life/squareLife";
import { countStats } from "../stats";
import { createPark } from "./createPark";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();
const park = DISTRICTS.park;

/** Resolution of the overlap check (metres). */
const CELL_M = 0.2;
const HALF = 1 / 2;
/** Equipment that is joined by design (the tower stands against the slide's platform): shrunk by this much when compared. */
const JOINT_TOLERANCE_M = 0.15;

type Group = "path" | "pad" | "equipment" | "furniture";

interface Shape {
  id: string;
  group: Group;
  box: GroundBox;
  contains: (x: number, z: number) => boolean;
}

const boxShape = (id: string, group: Group, box: GroundBox): Shape => ({
  id,
  group,
  box,
  contains: (x, z) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ,
});

function obstacleShape(obstacle: ParkObstacle, shrink: number): Shape {
  const group: Group = /^park:(bench|tree|lamp|bin|fountain)/.test(obstacle.id)
    ? "furniture"
    : "equipment";
  if (obstacle.kind === "circle") {
    const { center, radius } = obstacle;
    return {
      id: obstacle.id,
      group,
      box: {
        minX: center.x - radius,
        maxX: center.x + radius,
        minZ: center.z - radius,
        maxZ: center.z + radius,
      },
      contains: (x, z) => Math.hypot(x - center.x, z - center.z) <= radius - shrink,
    };
  }
  const yaw = degToRad(obstacle.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const { center, width, depth } = obstacle;
  const reach = Math.abs(cos) * width * HALF + Math.abs(sin) * depth * HALF;
  const reachZ = Math.abs(sin) * width * HALF + Math.abs(cos) * depth * HALF;
  return {
    id: obstacle.id,
    group,
    box: {
      minX: center.x - reach,
      maxX: center.x + reach,
      minZ: center.z - reachZ,
      maxZ: center.z + reachZ,
    },
    contains: (x, z) => {
      const dx = x - center.x;
      const dz = z - center.z;
      return (
        Math.abs(dx * cos - dz * sin) <= width * HALF - shrink &&
        Math.abs(dx * sin + dz * cos) <= depth * HALF - shrink
      );
    },
  };
}

function shapes(shrink = 0): Shape[] {
  return [
    ...PARK_PATHS.strips.map((strip) => boxShape(`path:${strip.id}`, "path", strip)),
    ...PARK_PADS.list.map((pad) => boxShape(`pad:${pad.id}`, "pad", pad.box)),
    ...parkObstacles().map((obstacle) => obstacleShape(obstacle, shrink)),
  ];
}

/** Which ground cells a shape covers. */
function cellsOf(shape: Shape): Set<string> {
  const cells = new Set<string>();
  const { box } = shape;
  for (let x = Math.floor(box.minX / CELL_M) * CELL_M; x <= box.maxX; x += CELL_M) {
    for (let z = Math.floor(box.minZ / CELL_M) * CELL_M; z <= box.maxZ; z += CELL_M) {
      if (shape.contains(x + CELL_M * HALF, z + CELL_M * HALF)) {
        cells.add(`${Math.round(x / CELL_M)},${Math.round(z / CELL_M)}`);
      }
    }
  }
  return cells;
}

/** Pairs that may share ground: the tower against the slide it is joined to. */
function mayOverlap(a: Shape, b: Shape): boolean {
  const ids = [a.id, b.id];
  return ids.includes("park:tower") && ids.includes("park:slide");
}

/** The pad an equipment obstacle belongs to. */
function padOf(id: string): string {
  const name = id.replace("park:", "");
  const key = (Object.keys(PAD_OF_ITEM) as (keyof typeof PAD_OF_ITEM)[]).find((item) =>
    name.startsWith(item === "springRider" ? "spring-rider" : item === "bars" ? "bars" : item),
  );
  if (!key) throw new Error(`no pad for ${id}`);
  return PAD_OF_ITEM[key];
}

describe("the park's layout (docs/adr/0019, 12C addendum)", () => {
  const all = shapes();

  it("keeps the pads and everything that stands in the park inside the fence, with room to spare", () => {
    const inner: GroundBox = {
      minX: PARK_BOUNDS.minX + PARK_EDGE_MARGIN_M,
      maxX: PARK_BOUNDS.maxX - PARK_EDGE_MARGIN_M,
      minZ: PARK_BOUNDS.minZ,
      maxZ: PARK_BOUNDS.maxZ - PARK_EDGE_MARGIN_M,
    };
    for (const shape of all.filter((entry) => entry.group !== "path")) {
      expect(shape.box.minX, shape.id).toBeGreaterThanOrEqual(inner.minX);
      expect(shape.box.maxX, shape.id).toBeLessThanOrEqual(inner.maxX);
      expect(shape.box.minZ, shape.id).toBeGreaterThanOrEqual(inner.minZ + PARK_EDGE_MARGIN_M);
      expect(shape.box.maxZ, shape.id).toBeLessThanOrEqual(inner.maxZ);
    }
    for (const strip of PARK_PATHS.strips) {
      expect(strip.minX, strip.id).toBeGreaterThanOrEqual(PARK_BOUNDS.minX);
      expect(strip.maxX, strip.id).toBeLessThanOrEqual(PARK_BOUNDS.maxX);
      expect(strip.minZ, strip.id).toBeGreaterThanOrEqual(PARK_BOUNDS.minZ);
      expect(strip.maxZ, strip.id).toBeLessThanOrEqual(PARK_BOUNDS.maxZ);
    }
  });

  it("lets no pad, path, piece of equipment or furniture lie on another", () => {
    const owners = new Map<string, Shape[]>();
    for (const shape of shapes(JOINT_TOLERANCE_M)) {
      for (const cell of cellsOf(shape)) owners.set(cell, [...(owners.get(cell) ?? []), shape]);
    }
    const clashes: string[] = [];
    for (const [cell, here] of owners) {
      for (const [i, a] of here.entries()) {
        for (const b of here.slice(i + 1)) {
          // Paths run into each other, and the pads are the ground under the equipment they carry.
          const groups = [a.group, b.group];
          if (groups.every((group) => group === "path")) continue;
          if (a.id === b.id || mayOverlap(a, b)) continue;
          const padAndOwn =
            groups.includes("pad") &&
            groups.includes("equipment") &&
            ((a.group === "pad" && a.id === `pad:${padOf(b.id)}`) ||
              (b.group === "pad" && b.id === `pad:${padOf(a.id)}`));
          if (!padAndOwn) clashes.push(`${a.id} / ${b.id} at ${cell}`);
        }
      }
    }
    expect(clashes.slice(0, 5)).toEqual([]);
  });

  it("stands every piece of equipment wholly on its own pad", () => {
    for (const shape of all.filter((entry) => entry.group === "equipment")) {
      const pad = PARK_PADS.list.find((candidate) => candidate.id === padOf(shape.id));
      if (!pad) throw new Error(`no pad for ${shape.id}`);
      expect(shape.box.minX, shape.id).toBeGreaterThanOrEqual(pad.box.minX);
      expect(shape.box.maxX, shape.id).toBeLessThanOrEqual(pad.box.maxX);
      expect(shape.box.minZ, shape.id).toBeGreaterThanOrEqual(pad.box.minZ);
      expect(shape.box.maxZ, shape.id).toBeLessThanOrEqual(pad.box.maxZ);
    }
  });

  it("lies off the plaza and puts the arrival on the ring path, south of all the equipment", () => {
    for (const shape of all) {
      expect(Math.hypot(shape.box.minX, shape.box.minZ), shape.id).toBeGreaterThan(PLAZA.radius);
    }
    const south = PARK_PATHS.strips.find((strip) => strip.id === "ring-south");
    if (!south) throw new Error("no south ring path");
    expect(boxContains(south, park.arrival)).toBe(true);
    for (const shape of all.filter((entry) => entry.group === "equipment")) {
      expect(shape.box.maxZ, shape.id).toBeLessThan(park.arrival.z);
    }
  });

  it("turns every bench to a play area it can see across a path", () => {
    for (const bench of PARK_BENCHES) {
      const yaw = degToRad(bench.yawDeg);
      const looksAt = { x: bench.x + Math.sin(yaw) * 5, z: bench.z + Math.cos(yaw) * 5 };
      const nearest = Math.min(
        ...PARK_PADS.list.map((pad) => distanceToBox(pad.box, looksAt.x, looksAt.z)),
      );
      expect(nearest, bench.id).toBeLessThan(3);
    }
  });

  it("keeps clear of the square's doors and spawn point", () => {
    for (const shape of all) {
      expect(
        Math.hypot(shape.box.minX - SPAWN_POINT.x, shape.box.minZ - SPAWN_POINT.z),
        shape.id,
      ).toBeGreaterThan(PROP_CLEARANCE.spawn);
    }
  });
});

describe("the park on the navigation grid", () => {
  const life = createSquareLife();
  const gate = mainGate(park).approach;
  const seats = life.seats
    .filter((seat) => boxContains(park.bounds, seat.ground))
    .map((seat) => [seat.id, seat.approach] as const);
  const apparatus = PARK_APPARATUS.flatMap((item) => [
    [`${item.id}:approach`, item.approach] as const,
    [`${item.id}:exit`, life.apparatus.get(item.id)?.exit ?? item.approach] as const,
  ]);

  it("joins the gate, the arrival point and the start and end of every apparatus", () => {
    const points = [["gate", gate] as const, ["arrival", park.arrival] as const, ...apparatus];
    for (const [name, point] of points) {
      expect(isWalkable(grid, point), name).toBe(true);
      expect(planRoute(grid, SPAWN_POINT, point)?.exact, name).toBe(true);
      expect(planRoute(grid, park.arrival, point)?.exact, name).toBe(true);
    }
  });

  it("brings the character within arrival distance of the approach of every seat", () => {
    // The walk may stop a little short where the grid is blocked (a seat stands in its own obstacle).
    expect(seats.length).toBeGreaterThan(8);
    for (const [name, point] of seats) {
      for (const from of [SPAWN_POINT, park.arrival]) {
        const route = planRoute(grid, from, point);
        expect(route, name).not.toBeNull();
        const stop = route?.target ?? { x: Infinity, z: Infinity };
        expect(Math.hypot(stop.x - point.x, stop.z - point.z), name).toBeLessThanOrEqual(
          SEATING.arriveM,
        );
      }
    }
  });

  it("blocks the equipment but lets the character walk under the monkey bars and along the paths", () => {
    for (const obstacle of parkObstacles()) {
      if (/^park:(bench|lamp|bin)/.test(obstacle.id)) continue;
      expect(isWalkable(grid, { x: obstacle.center.x, z: obstacle.center.z }), obstacle.id).toBe(
        false,
      );
    }
    // Under the rungs, between the two feet of each end, it is open.
    expect(isWalkable(grid, { x: -103, z: 72 })).toBe(true);
    for (const strip of PARK_PATHS.strips) {
      expect(
        isWalkable(grid, {
          x: (strip.minX + strip.maxX) * HALF,
          z: (strip.minZ + strip.maxZ) * HALF,
        }),
        strip.id,
      ).toBe(true);
    }
  });
});

describe("the park's build cost", () => {
  /** The shell (floor, fence and gate posts, name boards) is built apart: three calls. */
  const SHELL_CALLS = 3;
  const full = countStats(createPark(mats));
  const thin = countStats(createPark(mats, 0.5));

  it("stays within the district's budget, shell included", () => {
    expect(full.meshes + SHELL_CALLS).toBeLessThanOrEqual(park.budget.drawCalls);
    expect(full.triangles).toBeLessThanOrEqual(park.budget.triangles);
  });

  it("is about a dozen calls: three merged meshes and the moving parts", () => {
    expect(full.meshes).toBe(3 + 3 + 1);
  });

  it("thins its trees, lamps and bins on the low tier and keeps every call", () => {
    expect(thin.triangles).toBeLessThan(full.triangles);
    expect(thin.meshes).toBe(full.meshes);
  });
});

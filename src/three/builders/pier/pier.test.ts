import { Mesh, Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICT_MODELS, DISTRICT_MODEL_IDS } from "@/config/models";
import { BOATS } from "@/config/scenery";
import { DISTRICTS, boxContains, type GroundBox } from "@/config/districts";
import {
  BOAT_DOCK,
  MOTOR_BOAT,
  PIER_BENCHES,
  PIER_BENCH_SEAT_PREFIX,
  PIER_BOUNDS,
  PIER_BOAT,
  PIER_CARGO,
  PIER_CARGO_SOLID_M,
  PIER_DECK,
  PIER_HEAD,
  PIER_NAMES,
  PIER_TOP_Y,
  SEA_RECTS,
  pierObstacles,
} from "@/config/pier";
import { NIGHT_POOL_NAMES } from "@/config/nightPools";
import { COAST_X, GROUND_Y } from "@/config/world";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { createSquareLife } from "../../life/squareLife";
import { buildDistricts } from "../buildDistricts";
import { districtGroupName } from "../contract";
import { createBoat } from "../createBoat";
import { createSailboat } from "../createSailboat";
import { countStats } from "../stats";
import { createWalkablePier } from "./createPierBuild";

const mats = createFlatMaterialSet();
// The real baked models (public/models), as the browser loads them.
// The boat is not in the districts' list: `BoatDriver` draws it from the square's set.
const models = await loadModelSetFromDisk([...DISTRICT_MODEL_IDS, DISTRICT_MODELS.pier.boat]);
const grid = getWorldGrid();
const pier = DISTRICTS.pier;
const gym = DISTRICTS.gym;
const CORNERS = (box: GroundBox) => [
  { x: box.minX, z: box.minZ },
  { x: box.maxX, z: box.minZ },
  { x: box.minX, z: box.maxZ },
  { x: box.maxX, z: box.maxZ },
];
/** The quality tiers' foliage scales (config/quality.ts: low 0.5, medium and high 1). */
const LOW_TIER_SCALE = 0.5;
/** The shell of a district over the sea: the gate posts and the name board in one timber mesh (no floor, no fence). */
const SHELL_CALLS = 1;

describe("the pier on the district registry (docs/adr/0019, 12E)", () => {
  it("is open, over the water, without a fence, with its gate on the west", () => {
    expect(pier.open).toBe(true);
    expect(pier.overWater).toBe(true);
    expect(pier.shell.fence).toBe(false);
    expect(pier.gates[0]?.side).toBe("west");
    expect(pier.bounds).toEqual(PIER_BOUNDS);
  });

  it("keeps the deck and the head inside the district, the head wider than the deck", () => {
    for (const box of [PIER_DECK, PIER_HEAD]) {
      for (const corner of CORNERS(box)) expect(boxContains(pier.bounds, corner)).toBe(true);
    }
    expect(PIER_HEAD.maxZ - PIER_HEAD.minZ).toBeGreaterThan(PIER_DECK.maxZ - PIER_DECK.minZ);
    expect(PIER_DECK.maxX).toBe(PIER_HEAD.minX);
    // The deck runs from the sand out over the water.
    expect(PIER_DECK.minX).toBeLessThanOrEqual(COAST_X + 1);
    expect(PIER_HEAD.maxX).toBeGreaterThan(COAST_X);
  });

  it("lays its planks a hair over the ground the character walks on", () => {
    expect(PIER_TOP_Y).toBeGreaterThan(GROUND_Y);
    expect(PIER_TOP_Y - GROUND_Y).toBeLessThan(0.1);
  });

  it("starts its arrival on the deck", () => {
    expect(boxContains(PIER_DECK, pier.arrival)).toBe(true);
    expect(pier.arrival.x).toBeGreaterThan(COAST_X);
  });

  it("moors the boat on the head's south side, outside every solid of the sea", () => {
    expect(BOAT_DOCK.z).toBeGreaterThan(PIER_HEAD.maxZ);
    expect(BOAT_DOCK.boarding.z).toBeLessThan(PIER_HEAD.maxZ);
    expect(boxContains(PIER_HEAD, BOAT_DOCK.boarding)).toBe(true);
    expect(SEA_RECTS.some((rect) => rect.id === "pier-deck")).toBe(true);
    expect(SEA_RECTS.some((rect) => rect.id === "pier-head")).toBe(true);
  });
});

describe("the pier on the navigation grid", () => {
  it("is walkable on the deck and the head, and from the gym's arrival to the pier's arrival", () => {
    expect(isWalkable(grid, pier.arrival)).toBe(true);
    expect(isWalkable(grid, BOAT_DOCK.boarding)).toBe(true);
    const route = planRoute(grid, gym.arrival, pier.arrival);
    expect(route?.exact).toBe(true);
  });

  it("reaches the boarding point from the gym's arrival and from the pier's arrival", () => {
    for (const from of [gym.arrival, pier.arrival]) {
      expect(planRoute(grid, from, BOAT_DOCK.boarding)?.exact).toBe(true);
    }
  });

  it("closes off the water beside the deck", () => {
    const north = { x: (PIER_DECK.minX + PIER_DECK.maxX) / 2, z: PIER_DECK.minZ - 1 };
    const south = { x: north.x, z: PIER_DECK.maxZ + 1 };
    expect(isWalkable(grid, north)).toBe(false);
    expect(isWalkable(grid, south)).toBe(false);
  });

  it("seats on both benches and reaches each one's approach from the pier's arrival", () => {
    const seats = createSquareLife().seats.filter((seat) =>
      seat.id.startsWith(PIER_BENCH_SEAT_PREFIX),
    );
    expect(seats).toHaveLength(PIER_BENCHES.length);
    for (const seat of seats) {
      expect(seat.kind).toBe("bench");
      expect(isWalkable(grid, seat.approach), seat.id).toBe(true);
      expect(planRoute(grid, pier.arrival, seat.approach)?.exact, seat.id).toBe(true);
    }
  });
});

describe("the pier's build cost", () => {
  const full = countStats(createWalkablePier(mats));
  const medium = countStats(createWalkablePier(mats, 1));
  const low = countStats(createWalkablePier(mats, LOW_TIER_SCALE));

  it("stays within the district's budget, shell included, on every tier", () => {
    for (const [tier, stats] of [
      ["full", full],
      ["medium", medium],
      ["low", low],
    ] as const) {
      expect(stats.meshes + SHELL_CALLS, tier).toBeLessThanOrEqual(pier.budget.drawCalls);
      expect(stats.triangles, tier).toBeLessThanOrEqual(pier.budget.triangles);
    }
  });

  it("is four merged meshes and the light pools, with the names the scene looks for", () => {
    const group = createWalkablePier(mats);
    const names: string[] = [];
    group.traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    expect(group.name).toBe(PIER_NAMES.group);
    expect(names.sort()).toEqual(
      [
        PIER_NAMES.planks,
        PIER_NAMES.timber,
        PIER_NAMES.flat,
        PIER_NAMES.glass,
        NIGHT_POOL_NAMES.pier,
      ].sort(),
    );
  });

  it("thins its dressing on the low tier and keeps every call", () => {
    expect(low.triangles).toBeLessThan(full.triangles);
    expect(low.meshes).toBe(full.meshes);
    expect(medium.triangles).toBe(full.triangles);
  });

  it("is built with the other districts and within its own budget there", () => {
    const built = buildDistricts(mats);
    const group = built.getObjectByName(districtGroupName("pier"));
    if (!group) throw new Error("no pier group");
    const stats = countStats(group);
    expect(stats.meshes).toBeLessThanOrEqual(pier.budget.drawCalls);
    expect(stats.triangles).toBeLessThanOrEqual(pier.budget.triangles);
  });

  it("draws no floor of its own: the deck is the floor", () => {
    const built = buildDistricts(mats);
    const group = built.getObjectByName(districtGroupName("pier"));
    const floors: string[] = [];
    group?.traverse((object) => {
      if (object instanceof Mesh && object.name === "floor") floors.push(object.name);
    });
    expect(floors).toEqual([]);
  });
});

describe("the boats", () => {
  it("draws the motor boat with one mesh and one material", () => {
    const boat = createBoat(mats);
    expect(countStats(boat)).toMatchObject({ meshes: 1, materials: 1 });
    expect(boat.name).toBe("pier:boat");
  });

  it("keeps the motor boat's mesh out of the shadow map (it moves)", () => {
    const boat = createBoat(mats);
    boat.traverse((object) => {
      if (object instanceof Mesh) expect(object.castShadow).toBe(false);
    });
  });

  it("draws each sailing ship with one mesh and one material", () => {
    BOATS.forEach((spot) => {
      const ship = createSailboat(mats, spot.palette);
      expect(countStats(ship), `palette ${spot.palette}`).toMatchObject({
        meshes: 1,
        materials: 1,
      });
    });
  });
});

describe("the pier's cargo without its models (stage 15E)", () => {
  /** How far a drawn vertex of a stand-in may be from its obstacle's circle edge (a box's corner reaches past it). */
  const CORNER_REACH = Math.SQRT2;
  const GEOMETRY_TOLERANCE_M = 1e-3;
  const cargoSolids = pierObstacles().filter((o) => o.id.startsWith("pier:cargo:"));
  const group = createWalkablePier(mats);
  const vertices: { x: number; y: number; z: number }[] = [];
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const position = (object.geometry as BufferGeometry).getAttribute("position");
    for (let i = 0; i < position.count; i += 1) {
      vertices.push({ x: position.getX(i), y: position.getY(i), z: position.getZ(i) });
    }
  });

  it("has an obstacle for every piece of cargo", () => {
    expect(cargoSolids).toHaveLength(PIER_CARGO.length);
  });

  it("draws a stand-in on every cargo obstacle, so none is an invisible wall", () => {
    for (const obstacle of cargoSolids) {
      if (obstacle.kind !== "circle") throw new Error(`${obstacle.id} is not a circle`);
      const { center, radius } = obstacle;
      // The vertices of the stand-in: above the planks, within its solid circle (a box reaches to the corner).
      const standing = vertices.filter(
        (v) =>
          v.y > PIER_TOP_Y + GEOMETRY_TOLERANCE_M &&
          Math.hypot(v.x - center.x, v.z - center.z) <=
            radius * CORNER_REACH + GEOMETRY_TOLERANCE_M,
      );
      expect(standing.length, obstacle.id).toBeGreaterThan(0);
      // And it reaches out to the solid's edge on x or z (not a smaller thing in its middle).
      const reach = Math.max(...standing.map((v) => Math.abs(v.x - center.x)));
      expect(reach, obstacle.id).toBeGreaterThan(radius - GEOMETRY_TOLERANCE_M);
    }
  });
});

describe("the pier with its baked models (stage 15E)", () => {
  /** How far a hand-written footprint may be from the baked model's own bounds (metres). */
  const FOOTPRINT_TOLERANCE_M = 0.15;
  const ids = DISTRICT_MODELS.pier;
  const full = createWalkablePier(mats, 1, models);
  const stats = countStats(full);
  const meshNames = (group: ReturnType<typeof createWalkablePier>): string[] => {
    const names: string[] = [];
    group.traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    return names.sort();
  };

  it("has the same four named meshes as without them", () => {
    expect(meshNames(full)).toEqual(meshNames(createWalkablePier(mats)));
  });

  it("stays within the district's draw-call and triangle budget on every tier, shell included", () => {
    for (const scale of [1, LOW_TIER_SCALE]) {
      const built = countStats(createWalkablePier(mats, scale, models));
      expect(built.meshes + SHELL_CALLS, `scale ${scale}`).toBeLessThanOrEqual(
        pier.budget.drawCalls,
      );
      expect(built.triangles, `scale ${scale}`).toBeLessThanOrEqual(pier.budget.triangles);
    }
    expect(stats.triangles).toBeGreaterThan(countStats(createWalkablePier(mats)).triangles);
  });

  it("has a solid radius for each kind of cargo that matches its baked model", () => {
    const modelOf = { barrel: ids.barrel, crate: ids.crate, chest: ids.chest } as const;
    for (const kind of Object.keys(modelOf) as (keyof typeof modelOf)[]) {
      const size = models.boundsOf(modelOf[kind]).getSize(new Vector3());
      const half = Math.max(size.x, size.z) / 2;
      expect(Math.abs(half - PIER_CARGO_SOLID_M[kind]), kind).toBeLessThanOrEqual(
        FOOTPRINT_TOLERANCE_M,
      );
    }
  });

  it("keeps the speed boat's hull at the motor boat's measures, on the same pivot and mesh", () => {
    const along = MOTOR_BOAT.outline.map((point) => Math.abs(point.along));
    const across = MOTOR_BOAT.outline.map((point) => Math.abs(point.across));
    const length = Math.max(...along) * 2;
    const width = Math.max(...across) * 2;
    const boat = createBoat(mats, models);
    expect(boat.name).toBe(PIER_BOAT.pivot);
    expect(countStats(boat)).toMatchObject({ meshes: 1, materials: 1 });
    expect(boat.getObjectByName(PIER_BOAT.mesh)).toBeInstanceOf(Mesh);
    const size = models.boundsOf(ids.boat).getSize(new Vector3());
    expect(Math.abs(size.z - length)).toBeLessThanOrEqual(FOOTPRINT_TOLERANCE_M);
    expect(Math.abs(size.x - width)).toBeLessThanOrEqual(FOOTPRINT_TOLERANCE_M);
  });
});

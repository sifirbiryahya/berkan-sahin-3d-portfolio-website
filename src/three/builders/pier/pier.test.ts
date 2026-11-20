import { Mesh } from "three";
import { describe, expect, it } from "vitest";

import { BOATS } from "@/config/scenery";
import { DISTRICTS, boxContains, type GroundBox } from "@/config/districts";
import {
  BOAT_DOCK,
  PIER_BENCHES,
  PIER_BENCH_SEAT_PREFIX,
  PIER_BOUNDS,
  PIER_DECK,
  PIER_HEAD,
  PIER_NAMES,
  PIER_TOP_Y,
  SEA_RECTS,
} from "@/config/pier";
import { COAST_X, GROUND_Y } from "@/config/world";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";

import { createSquareLife } from "../../life/squareLife";
import { buildDistricts } from "../buildDistricts";
import { districtGroupName } from "../contract";
import { createBoat } from "../createBoat";
import { createSailboat } from "../createSailboat";
import { countStats } from "../stats";
import { createWalkablePier } from "./createPierBuild";

const mats = createFlatMaterialSet();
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

  it("is four merged meshes with the names the scene looks for", () => {
    const group = createWalkablePier(mats);
    const names: string[] = [];
    group.traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    expect(group.name).toBe(PIER_NAMES.group);
    expect(names.sort()).toEqual(
      [PIER_NAMES.planks, PIER_NAMES.timber, PIER_NAMES.flat, PIER_NAMES.glass].sort(),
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

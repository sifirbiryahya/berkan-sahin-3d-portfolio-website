import { describe, expect, it, vi } from "vitest";

import { groundDistance } from "@/lib/geometry";

import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  BACK_YARDS,
  BARRELS,
  BENCHES,
  BUSHES,
  CRATES,
  DOOR_LANES,
  FLOWER_BUSHES,
  PROP_CLEARANCE,
  STALLS,
  TREES,
  distanceToSegment,
  type PropSpot,
} from "./props";
import { SPAWN_POINT, WORLD_HOUSE_LIST } from "./world";

const DRESSING: Record<string, readonly PropSpot[]> = {
  bushes: BUSHES,
  "flower bushes": FLOWER_BUSHES,
  benches: BENCHES,
  stalls: STALLS,
  crates: CRATES,
  barrels: BARRELS,
};
const MIN_TREES = 25;

describe("the dressing of the square", () => {
  it("has plenty of every kind (the square should look lush)", () => {
    expect(TREES.round.length + TREES.cypress.length + TREES.pine.length).toBeGreaterThan(
      MIN_TREES,
    );
    expect(TREES.pine.length).toBeGreaterThan(0);
    expect(BUSHES.length).toBeGreaterThan(0);
    expect(FLOWER_BUSHES.length).toBeGreaterThan(0);
    expect(ALL_PLANTERS.length).toBeGreaterThan(WORLD_HOUSE_LIST.length * 2);
    expect(ALL_LANTERNS.length).toBeGreaterThan(WORLD_HOUSE_LIST.length * 2);
    expect(STALLS.length).toBeGreaterThan(0);
    expect(BENCHES.length).toBeGreaterThan(0);
    expect(CRATES.length).toBeGreaterThan(0);
    expect(BARRELS.length).toBeGreaterThan(0);
  });

  it("is repeatable: no randomness at run time", async () => {
    vi.resetModules();
    const again = await import("./props");
    expect(again.BUSHES).toEqual(BUSHES);
    expect(again.TREES.pine).toEqual(TREES.pine);
  });

  it("keeps the spawn point and the yard behind every house free", () => {
    for (const [name, spots] of Object.entries(DRESSING)) {
      for (const spot of spots) {
        expect(
          groundDistance({ x: spot.x, y: 0, z: spot.z }, SPAWN_POINT),
          `${name} at ${spot.x},${spot.z}`,
        ).toBeGreaterThanOrEqual(PROP_CLEARANCE.spawn);
        for (const yard of BACK_YARDS) {
          expect(
            groundDistance({ x: spot.x, y: 0, z: spot.z }, yard),
            `${name} at ${spot.x},${spot.z}`,
          ).toBeGreaterThanOrEqual(PROP_CLEARANCE.backYard.radius);
        }
      }
    }
    expect(BACK_YARDS).toHaveLength(WORLD_HOUSE_LIST.length);
  });

  it("keeps a free lane from every door to the fountain", () => {
    for (const lane of DOOR_LANES) {
      for (const spots of Object.values(DRESSING)) {
        for (const spot of spots) {
          expect(distanceToSegment(spot, lane.from, lane.to)).toBeGreaterThanOrEqual(
            PROP_CLEARANCE.doorLane,
          );
        }
      }
    }
  });
});

describe("distanceToSegment", () => {
  it("measures to the nearest point of the segment, ends included", () => {
    const a = { x: 0, z: 0 };
    const b = { x: 10, z: 0 };
    expect(distanceToSegment({ x: 5, z: 3 }, a, b)).toBeCloseTo(3);
    expect(distanceToSegment({ x: -4, z: 3 }, a, b)).toBeCloseTo(5);
    expect(distanceToSegment({ x: 14, z: 3 }, a, b)).toBeCloseTo(5);
    expect(distanceToSegment({ x: 3, z: 4 }, a, a)).toBeCloseTo(5);
  });
});

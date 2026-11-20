import { describe, expect, it, vi } from "vitest";

import { groundDistance } from "@/lib/geometry";

import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  BACK_YARDS,
  BENCHES,
  BUSHES,
  DOOR_LANES,
  FLOWER_BEDS,
  FLOWER_BUSHES,
  PROP_CLEARANCE,
  TREES,
  MARKET_STALLS,
  WELLS,
  distanceToSegment,
  type PropSpot,
} from "./props";
import { PLAZA, SPAWN_POINT, WORLD_HOUSE_LIST } from "./world";

const DRESSING: Record<string, readonly PropSpot[]> = {
  "round trees": TREES.round,
  cypresses: TREES.cypress,
  pines: TREES.pine,
  bushes: BUSHES,
  "flower bushes": FLOWER_BUSHES,
  benches: BENCHES,
  wells: WELLS,
  "market stalls": MARKET_STALLS,
  "flower beds": FLOWER_BEDS,
};

/**
 * The square is kept open (stage 11, docs/adr/0016): a handful of frame trees, a loose hedge, few
 * props on the cobbles. These caps are the design, not a performance limit.
 */
const OPEN_SQUARE = {
  maxTrees: 16,
  /** Trees standing on the cobbles themselves (the frame trees stand beyond the rim). */
  maxTreesOnPlaza: 0,
  maxBushes: 24,
  /** Props on the cobbles inside this distance from the rim (benches, well, beds, flower bushes). */
  innerMargin: 3,
  maxInnerProps: 8,
} as const;

describe("the dressing of the square", () => {
  const trees = [...TREES.round, ...TREES.cypress, ...TREES.pine];

  it("has every kind, but only a few of each (the square stays open)", () => {
    expect(TREES.round.length).toBeGreaterThan(0);
    expect(TREES.cypress.length).toBeGreaterThan(0);
    expect(TREES.pine.length).toBeGreaterThan(0);
    expect(trees.length).toBeLessThanOrEqual(OPEN_SQUARE.maxTrees);
    expect(BUSHES.length).toBeGreaterThan(0);
    expect(FLOWER_BUSHES.length).toBeGreaterThan(0);
    expect(BUSHES.length + FLOWER_BUSHES.length).toBeLessThanOrEqual(OPEN_SQUARE.maxBushes);
    expect(ALL_PLANTERS.length).toBeGreaterThan(WORLD_HOUSE_LIST.length * 2);
    expect(ALL_LANTERNS.length).toBeGreaterThan(WORLD_HOUSE_LIST.length * 2);
    expect(BENCHES.length).toBeGreaterThan(0);
    expect(WELLS).toHaveLength(1);
    expect(FLOWER_BEDS.length).toBeGreaterThan(0);
  });

  it("keeps the trees off the cobbles and the middle of the plaza nearly empty", () => {
    const onPlaza = trees.filter((spot) => Math.hypot(spot.x, spot.z) < PLAZA.radius);
    expect(onPlaza.length).toBeLessThanOrEqual(OPEN_SQUARE.maxTreesOnPlaza);
    const inner = Object.values(DRESSING)
      .flat()
      .filter((spot) => Math.hypot(spot.x, spot.z) < PLAZA.radius - OPEN_SQUARE.innerMargin);
    expect(inner.length).toBeLessThanOrEqual(OPEN_SQUARE.maxInnerProps);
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

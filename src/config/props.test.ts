import { describe, expect, it, vi } from "vitest";

import { groundDistance } from "@/lib/geometry";

import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  BACK_YARDS,
  BARRELS,
  BENCHES,
  BUSHES,
  CRATE_STACKS,
  CRATES,
  DOOR_LANES,
  FLOWER_BEDS,
  FLOWER_BUSHES,
  PROP_CLEARANCE,
  SACKS,
  STALLS,
  TREES,
  WELLS,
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
  "crate stacks": CRATE_STACKS,
  wells: WELLS,
  "flower beds": FLOWER_BEDS,
  sacks: SACKS,
};
/** The foreground (between the camera and the fountain): z south of the fountain, inside the plaza. */
const FOREGROUND = { minZ: 6, maxRadius: 18 };
const MIN_FOREGROUND_PROPS = 15;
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

  it("fills the foreground with props (stalls, well, beds, stacks, sacks, barrels)", () => {
    const inForeground = Object.values(DRESSING)
      .flat()
      .filter(
        (spot) => spot.z > FOREGROUND.minZ && Math.hypot(spot.x, spot.z) < FOREGROUND.maxRadius,
      );
    // The ones that stand there on purpose (the rim dressing adds more on top of these).
    const authored = [...WELLS, ...FLOWER_BEDS, ...SACKS, ...CRATE_STACKS, ...STALLS, ...BARRELS];
    expect(authored.filter((spot) => inForeground.includes(spot)).length).toBeGreaterThanOrEqual(
      MIN_FOREGROUND_PROPS,
    );
    expect(WELLS).toHaveLength(1);
    expect(FLOWER_BEDS.length).toBeGreaterThanOrEqual(4);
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

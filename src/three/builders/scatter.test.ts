import { describe, expect, it } from "vitest";

import { FOREST, GROUND_COVER } from "@/config/flora";
import {
  DOOR_LANES,
  PROP_CLEARANCE,
  distanceToSegment,
  insideHouseFootprint,
} from "@/config/props";
import { QUALITY } from "@/config/quality";
import { PIER } from "@/config/scenery";
import { COAST_X, PLAZA, WORLD_HOUSE_LIST } from "@/config/world";

import {
  flowerPlantings,
  forestPlantings,
  isCoverFree,
  scaledCount,
  takeScaled,
  tuftPlantings,
  type Planting,
} from "./scatter";
import { landHeight, pathAmount } from "./terrain";

const tufts = tuftPlantings();
const flowers = flowerPlantings();
const forest = forestPlantings();
const MIN_SHARE = 0.6;
const GRID_CELL_M = 20;

function expectOutOfTheWay(items: readonly Planting[], label: string, margin: number): void {
  for (const item of items) {
    const where = `${label} at ${item.x.toFixed(1)},${item.z.toFixed(1)}`;
    expect(Math.hypot(item.x, item.z), where).toBeGreaterThanOrEqual(PLAZA.radius);
    expect(item.x, where).toBeLessThan(COAST_X - margin);
    for (const house of WORLD_HOUSE_LIST) {
      expect(insideHouseFootprint(item, house, 0), where).toBe(false);
      const approach = Math.hypot(
        item.x - house.doorApproachPoint.x,
        item.z - house.doorApproachPoint.z,
      );
      expect(approach, where).toBeGreaterThanOrEqual(PROP_CLEARANCE.approach);
    }
    for (const lane of DOOR_LANES) {
      expect(distanceToSegment(item, lane.from, lane.to), where).toBeGreaterThanOrEqual(
        PROP_CLEARANCE.doorLane,
      );
    }
    if (item.x > PIER.startX) expect(Math.abs(item.z - PIER.z)).toBeGreaterThan(PIER.width / 2);
  }
}

describe("scaledCount / takeScaled", () => {
  it("scales, rounds and never drops a non-empty list to nothing", () => {
    expect(scaledCount(100, 0.5)).toBe(50);
    expect(scaledCount(100, 1)).toBe(100);
    expect(scaledCount(3, 0.01)).toBe(1);
    expect(scaledCount(0, 0.5)).toBe(0);
    expect(takeScaled([1, 2, 3, 4], 0.5)).toEqual([1, 2]);
  });

  it("the low tier builds less than the medium and high tiers", () => {
    expect(takeScaled(tufts, QUALITY.low.foliageScale).length).toBeLessThan(
      takeScaled(tufts, QUALITY.medium.foliageScale).length,
    );
    expect(takeScaled(forest, QUALITY.low.foliageScale).length).toBeLessThan(forest.length);
  });
});

describe("ground cover", () => {
  it("is deterministic", () => {
    expect(tuftPlantings()).toEqual(tufts);
    expect(flowerPlantings()).toEqual(flowers);
  });

  it("has about the planned number of tufts and flowers (a few fall off the free ground)", () => {
    expect(tufts.length).toBeGreaterThan(GROUND_COVER.tufts.count * MIN_SHARE);
    expect(tufts.length).toBeLessThanOrEqual(GROUND_COVER.tufts.count);
    expect(flowers.length).toBeGreaterThan(GROUND_COVER.flowers.count * MIN_SHARE);
    expect(flowers.length).toBeLessThanOrEqual(GROUND_COVER.flowers.count);
  });

  it("stays off the cobbles, the houses, the door lanes, the quay and the pier", () => {
    expectOutOfTheWay(tufts, "tuft", GROUND_COVER.quayMarginM);
    expectOutOfTheWay(flowers, "flower", GROUND_COVER.quayMarginM);
  });

  it("stands on the ground (the hills own height) and avoids the earth paths", () => {
    for (const item of [...tufts, ...flowers]) {
      expect(item.y).toBe(landHeight(item.x, item.z));
      expect(pathAmount(item.x, item.z)).toBeLessThanOrEqual(FOREST.pathAvoid);
    }
  });

  it("a prefix of the list still covers many patches (thinner, not smaller)", () => {
    const cells = (items: readonly Planting[]) =>
      new Set(
        items.map(
          (item) => `${Math.round(item.x / GRID_CELL_M)},${Math.round(item.z / GRID_CELL_M)}`,
        ),
      ).size;
    expect(cells(takeScaled(tufts, 0.5))).toBeGreaterThan(cells(tufts) * MIN_SHARE);
  });

  it("isCoverFree rejects the plaza and the sea, and accepts open lawn", () => {
    expect(isCoverFree(0, 0, PLAZA.radius)).toBe(false);
    expect(isCoverFree(COAST_X, 5, 0)).toBe(false);
    expect(isCoverFree(-40, 5, PLAZA.radius)).toBe(true);
  });
});

describe("forests", () => {
  it("is deterministic and not empty", () => {
    expect(forestPlantings()).toEqual(forest);
    expect(forest.length).toBeGreaterThan(100);
  });

  it("holds both kinds of tree, scaled and turned", () => {
    expect(forest.some((tree) => tree.kind === "pine")).toBe(true);
    expect(forest.some((tree) => tree.kind === "round")).toBe(true);
    for (const tree of forest) {
      expect(tree.scale).toBeGreaterThanOrEqual(FOREST.scale.min);
      expect(tree.scale).toBeLessThanOrEqual(FOREST.scale.max);
    }
  });

  it("stands beyond the near trees, off the paths and away from the coast, sunk into the hills", () => {
    for (const tree of forest) {
      expect(Math.hypot(tree.x, tree.z)).toBeGreaterThanOrEqual(FOREST.minTreeRadius);
      expect(tree.x).toBeLessThan(COAST_X - FOREST.coastMarginM);
      expect(pathAmount(tree.x, tree.z)).toBeLessThanOrEqual(FOREST.pathAvoid);
      expect(tree.y).toBeCloseTo(landHeight(tree.x, tree.z) - FOREST.sinkM);
    }
  });
});

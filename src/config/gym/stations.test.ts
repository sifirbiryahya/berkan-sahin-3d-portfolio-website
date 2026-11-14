import { describe, expect, it } from "vitest";

import { degToRad } from "@/lib/geometry";

import type { ParkItem } from "../park/equipment";
import { BENCH_PRESS, PULLUP, SITUP } from "./equipment";
import { APPROACH_M, GYM_STATIONS, stationApproach } from "./stations";

const PRECISION = 9;
const TURNED_DEG = 45;
const PAD_MIDDLE_M = 0.7;

describe("gym station approach points", () => {
  it("keeps the places of the stations as they were (offset along the world's z axis)", () => {
    const [pullup, bench, situp] = GYM_STATIONS;
    if (!pullup || !bench || !situp) throw new Error("the gym has three stations");
    for (const [station, distance] of [
      [pullup, APPROACH_M.pullup],
      [bench, APPROACH_M.bench],
      [situp, APPROACH_M.bench],
    ] as const) {
      expect(station.approach.x, station.id).toBeCloseTo(station.ground.x, PRECISION);
      expect(station.approach.z, station.id).toBeCloseTo(station.ground.z + distance, PRECISION);
    }
  });

  it("derives the existing stations from their items", () => {
    expect(GYM_STATIONS.map((station) => station.item)).toEqual([
      PULLUP.item,
      BENCH_PRESS.item,
      SITUP.item,
    ]);
  });

  it("turns with the item: a bench at 45 degrees is walked to from its own side", () => {
    const item: ParkItem = { at: { x: 10, z: 20 }, yawDeg: TURNED_DEG };
    const approach = stationApproach("benchPress", item, PAD_MIDDLE_M);
    const yaw = degToRad(TURNED_DEG);
    // The item's -x side, level with the middle of the pad along the item's z.
    expect(approach.x).toBeCloseTo(
      item.at.x - APPROACH_M.bench * Math.cos(yaw) + PAD_MIDDLE_M * Math.sin(yaw),
      PRECISION,
    );
    expect(approach.z).toBeCloseTo(
      item.at.z + APPROACH_M.bench * Math.sin(yaw) + PAD_MIDDLE_M * Math.cos(yaw),
      PRECISION,
    );
  });

  it("puts a turned bar's approach in front of the bar, at the same distance", () => {
    const item: ParkItem = { at: { x: 0, z: 0 }, yawDeg: TURNED_DEG };
    const approach = stationApproach("pullup", item);
    expect(Math.hypot(approach.x, approach.z)).toBeCloseTo(APPROACH_M.pullup, PRECISION);
    expect(approach.x).toBeCloseTo(Math.sin(degToRad(TURNED_DEG)) * APPROACH_M.pullup, PRECISION);
    expect(approach.z).toBeCloseTo(Math.cos(degToRad(TURNED_DEG)) * APPROACH_M.pullup, PRECISION);
  });
});

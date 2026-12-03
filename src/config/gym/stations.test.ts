import { describe, expect, it } from "vitest";

import { degToRad } from "@/lib/geometry";

import type { ParkItem } from "../park/equipment";
import { PULLUP, SITUP } from "./equipment";
import { GYM_MACHINES } from "./machines";
import { APPROACH_M, FREE_WEIGHTS, GYM_STATIONS, STATION_IDS, stationApproach } from "./stations";

const PRECISION = 9;
const TURNED_DEG = 45;
const PAD_MIDDLE_M = 0.7;

describe("gym station approach points", () => {
  it("keeps the pull-up bar's approach in front of the bar (offset along the world's z axis)", () => {
    const pullup = GYM_STATIONS.find((station) => station.id === STATION_IDS.pullup);
    if (!pullup) throw new Error("the gym has a pull-up bar");
    expect(pullup.approach.x).toBeCloseTo(pullup.ground.x, PRECISION);
    expect(pullup.approach.z).toBeCloseTo(pullup.ground.z + APPROACH_M.pullup, PRECISION);
  });

  it("walks to a free-weight spot from in front of it", () => {
    for (const id of [STATION_IDS.lateralRaise, STATION_IDS.dumbbellCurl, STATION_IDS.ezCurl]) {
      const station = GYM_STATIONS.find((candidate) => candidate.id === id);
      if (!station) throw new Error(id);
      expect(station.approach.x, id).toBeCloseTo(station.ground.x, PRECISION);
      expect(station.approach.z, id).toBeCloseTo(station.ground.z + APPROACH_M.free, PRECISION);
    }
  });

  it("derives every station from its item: the outdoor bar and sit-up bench, a machine or a free-weight spot", () => {
    const machineItems = GYM_MACHINES.map((machine) => machine.item);
    const freeItems = [FREE_WEIGHTS.lateralRaise, FREE_WEIGHTS.dumbbellCurl, FREE_WEIGHTS.ezCurl];
    for (const station of GYM_STATIONS) {
      expect([PULLUP.item, SITUP.item, ...machineItems, ...freeItems], station.id).toContainEqual(
        station.item,
      );
    }
  });

  it("has one station of each kind, with the id the usables name it by", () => {
    expect(GYM_STATIONS.map((station) => station.id).sort()).toEqual(
      Object.values(STATION_IDS).sort(),
    );
    for (const station of GYM_STATIONS) expect(STATION_IDS[station.kind]).toBe(station.id);
  });

  it("names every moving part once across the gym", () => {
    const names = GYM_STATIONS.flatMap((station) => station.moving.map((part) => part.name));
    expect(new Set(names).size).toBe(names.length);
  });

  it("turns with the item: a bench at 45 degrees is walked to from its own side", () => {
    const item: ParkItem = { at: { x: 10, z: 20 }, yawDeg: TURNED_DEG };
    const approach = stationApproach("bench", item, PAD_MIDDLE_M);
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

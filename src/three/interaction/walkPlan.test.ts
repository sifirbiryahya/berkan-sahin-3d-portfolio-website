import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { SPAWN_POINT, WORLD_HOUSES } from "@/config/world";

import { cameBackFromHouse, hasNewRequest, planWalk } from "./walkPlan";
import { doorEntryPose } from "./spawn";

describe("planWalk", () => {
  it("walks to the door-front point of the chosen house", () => {
    const { doorApproachPoint } = WORLD_HOUSES.cv;
    expect(planWalk({ destination: "house", targetHouseId: "cv" }, false)).toEqual({
      kind: "walk",
      point: { x: doorApproachPoint.x, z: doorApproachPoint.z },
    });
  });

  it("places the character at the door, facing it, under reduced motion", () => {
    const { point, yawDeg } = doorEntryPose("posts");
    expect(planWalk({ destination: "house", targetHouseId: "posts" }, true)).toEqual({
      kind: "place",
      point,
      yawDeg,
    });
  });

  it("walks home to the middle of the square, or is placed there under reduced motion", () => {
    const point = { x: SPAWN_POINT.x, z: SPAWN_POINT.z };
    expect(planWalk({ destination: "home", targetHouseId: null }, false)).toEqual({
      kind: "walk",
      point,
    });
    expect(planWalk({ destination: "home", targetHouseId: null }, true)).toEqual({
      kind: "place",
      point,
      yawDeg: CHARACTER.spawnYawDeg,
    });
  });

  it("plans nothing for ground walks and for idle (the input plans ground walks itself)", () => {
    expect(planWalk({ destination: "ground", targetHouseId: null }, false)).toEqual({
      kind: "none",
    });
    expect(planWalk({ destination: null, targetHouseId: null }, true)).toEqual({ kind: "none" });
    // A house destination without a house is not a request either.
    expect(planWalk({ destination: "house", targetHouseId: null }, false)).toEqual({
      kind: "none",
    });
  });
});

describe("hasNewRequest", () => {
  it("is true only when the counter changed and the destination is a house or home", () => {
    expect(hasNewRequest({ requestId: 2, destination: "house" }, { requestId: 1 })).toBe(true);
    expect(hasNewRequest({ requestId: 2, destination: "home" }, { requestId: 1 })).toBe(true);
    expect(hasNewRequest({ requestId: 1, destination: "house" }, { requestId: 1 })).toBe(false);
    expect(hasNewRequest({ requestId: 2, destination: "ground" }, { requestId: 1 })).toBe(false);
    expect(hasNewRequest({ requestId: 2, destination: null }, { requestId: 1 })).toBe(false);
  });
});

describe("cameBackFromHouse", () => {
  it("is true when inside or exiting turns idle with a house remembered", () => {
    for (const phase of ["inside", "exiting"] as const) {
      expect(cameBackFromHouse({ phase: "idle", lastHouseId: "cv" }, { phase })).toBe(true);
    }
  });

  it("is false for every other change, and with no house remembered", () => {
    expect(cameBackFromHouse({ phase: "idle", lastHouseId: null }, { phase: "inside" })).toBe(
      false,
    );
    expect(cameBackFromHouse({ phase: "idle", lastHouseId: "cv" }, { phase: "moving" })).toBe(
      false,
    );
    expect(cameBackFromHouse({ phase: "inside", lastHouseId: "cv" }, { phase: "inside" })).toBe(
      false,
    );
    expect(cameBackFromHouse({ phase: "moving", lastHouseId: "cv" }, { phase: "inside" })).toBe(
      false,
    );
  });
});

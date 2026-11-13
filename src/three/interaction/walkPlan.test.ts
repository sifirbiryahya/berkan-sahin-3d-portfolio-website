import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { DISTRICTS } from "@/config/districts";
import { SPAWN_POINT, WORLD_HOUSES } from "@/config/world";

import { handedOverGroundPoint, hasNewRequest, mustReturnToDoor, planWalk } from "./walkPlan";
import { doorEntryPose } from "./spawn";

describe("planWalk", () => {
  it("walks to the door-front point of the chosen house", () => {
    const { doorApproachPoint } = WORLD_HOUSES.cv;
    expect(
      planWalk({ destination: "house", targetHouseId: "cv", targetDistrictId: null }, false),
    ).toEqual({
      kind: "walk",
      point: { x: doorApproachPoint.x, z: doorApproachPoint.z },
    });
  });

  it("places the character at the door, facing it, under reduced motion", () => {
    const { point, yawDeg } = doorEntryPose("posts");
    expect(
      planWalk({ destination: "house", targetHouseId: "posts", targetDistrictId: null }, true),
    ).toEqual({
      kind: "place",
      point,
      yawDeg,
    });
  });

  it("walks home to the middle of the square, or is placed there under reduced motion", () => {
    const point = { x: SPAWN_POINT.x, z: SPAWN_POINT.z };
    expect(
      planWalk({ destination: "home", targetHouseId: null, targetDistrictId: null }, false),
    ).toEqual({
      kind: "walk",
      point,
    });
    expect(
      planWalk({ destination: "home", targetHouseId: null, targetDistrictId: null }, true),
    ).toEqual({
      kind: "place",
      point,
      yawDeg: CHARACTER.spawnYawDeg,
    });
  });

  it("plans nothing for ground walks and for idle (the input plans ground walks itself)", () => {
    expect(
      planWalk({ destination: "ground", targetHouseId: null, targetDistrictId: null }, false),
    ).toEqual({
      kind: "none",
    });
    expect(
      planWalk({ destination: null, targetHouseId: null, targetDistrictId: null }, true),
    ).toEqual({ kind: "none" });
    // A house destination without a house is not a request either.
    expect(
      planWalk({ destination: "house", targetHouseId: null, targetDistrictId: null }, false),
    ).toEqual({
      kind: "none",
    });
  });
});

describe("planWalk to a district (docs/adr/0019)", () => {
  it("walks to the district's arrival point, or is placed there facing north under reduced motion", () => {
    const point = { ...DISTRICTS.park.arrival };
    const request = {
      destination: "district",
      targetHouseId: null,
      targetDistrictId: "park",
    } as const;
    expect(planWalk(request, false)).toEqual({ kind: "walk", point });
    expect(planWalk(request, true)).toEqual({
      kind: "place",
      point,
      yawDeg: CHARACTER.spawnYawDeg,
    });
  });

  it("is a new request the bridge plans", () => {
    expect(hasNewRequest({ requestId: 3, destination: "district" }, { requestId: 2 })).toBe(true);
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

describe("handedOverGroundPoint", () => {
  const queuedGround = { phase: "exiting", queued: { kind: "ground", x: 5, z: -2 } } as const;
  const walkingGround = { phase: "moving", destination: "ground" } as const;

  it("is the queued point when the exit just ended and the machine walks to the ground", () => {
    expect(handedOverGroundPoint(walkingGround, queuedGround)).toEqual({ x: 5, z: -2 });
  });

  it("is nothing for houses and home (they are planned from the request counter)", () => {
    for (const queued of [{ kind: "house", houseId: "cv" }, { kind: "home" }] as const) {
      expect(
        handedOverGroundPoint(
          { phase: "moving", destination: queued.kind === "home" ? "home" : "house" },
          { phase: "exiting", queued },
        ),
      ).toBeNull();
    }
  });

  it("is nothing while the exit goes on, when it ended without walking, or with no request", () => {
    expect(handedOverGroundPoint({ phase: "exiting", destination: null }, queuedGround)).toBeNull();
    expect(handedOverGroundPoint({ phase: "idle", destination: null }, queuedGround)).toBeNull();
    expect(handedOverGroundPoint(walkingGround, { phase: "exiting", queued: null })).toBeNull();
  });

  it("is nothing for an ordinary click on the ground (the input planned that one itself)", () => {
    expect(handedOverGroundPoint(walkingGround, { phase: "idle", queued: null })).toBeNull();
    expect(
      handedOverGroundPoint(walkingGround, { phase: "moving", queued: queuedGround.queued }),
    ).toBeNull();
  });
});

describe("mustReturnToDoor", () => {
  it("is true on the square while the character is still out of sight", () => {
    for (const phase of ["idle", "moving", "approachingDoor"] as const) {
      expect(mustReturnToDoor({ phase }, { phase: "inside" }, true)).toBe(true);
    }
  });

  it("is true when an entry ends before it completed, even if the character was not hidden yet", () => {
    expect(mustReturnToDoor({ phase: "idle" }, { phase: "entering" }, false)).toBe(true);
  });

  it("is false while a sequence runs, inside, and whenever the character is where it should be", () => {
    for (const phase of ["entering", "inside", "exiting"] as const) {
      expect(mustReturnToDoor({ phase }, { phase: "idle" }, true)).toBe(false);
    }
    expect(mustReturnToDoor({ phase: "idle" }, { phase: "moving" }, false)).toBe(false);
    expect(mustReturnToDoor({ phase: "idle" }, { phase: "exiting" }, false)).toBe(false);
  });
});

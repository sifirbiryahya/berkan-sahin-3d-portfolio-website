import { describe, expect, it } from "vitest";

import { INTERACTION } from "@/config/interaction";
import { degToRad } from "@/lib/geometry";

import { doorAngleRad, easeOpening, isDoorOpen, wantsDoorOpen } from "./doorMotion";

const { door } = INTERACTION;
const NEAR = door.openDistanceM / 2;
const FAR = door.openDistanceM * 2;

describe("wantsDoorOpen", () => {
  it("opens for the target house once the character is near, while walking or at the door", () => {
    for (const phase of ["moving", "approachingDoor", "entering"] as const) {
      expect(wantsDoorOpen({ phase, targetHouseId: "cv" }, "cv", NEAR)).toBe(true);
    }
  });

  it("stays shut while the character is still far away", () => {
    expect(wantsDoorOpen({ phase: "moving", targetHouseId: "cv" }, "cv", FAR)).toBe(false);
  });

  it("stays shut for every other house", () => {
    expect(wantsDoorOpen({ phase: "entering", targetHouseId: "cv" }, "posts", NEAR)).toBe(false);
  });

  it("stays shut when nobody heads for a house, and inside or exiting", () => {
    expect(wantsDoorOpen({ phase: "idle", targetHouseId: null }, "cv", NEAR)).toBe(false);
    expect(wantsDoorOpen({ phase: "moving", targetHouseId: null }, "cv", NEAR)).toBe(false);
    for (const phase of ["idle", "inside", "exiting"] as const) {
      expect(wantsDoorOpen({ phase, targetHouseId: "cv" }, "cv", NEAR)).toBe(false);
    }
  });

  it("opens exactly at the configured distance", () => {
    const state = { phase: "moving", targetHouseId: "cv" } as const;
    expect(wantsDoorOpen(state, "cv", door.openDistanceM)).toBe(true);
    expect(wantsDoorOpen(state, "cv", door.openDistanceM + 0.01)).toBe(false);
  });
});

describe("easeOpening", () => {
  it("moves towards the target without overshooting", () => {
    let opening = 0;
    for (let i = 0; i < 600; i += 1) {
      opening = easeOpening(opening, 1, 1 / 60, false);
      expect(opening).toBeLessThanOrEqual(1);
    }
    expect(opening).toBeGreaterThan(0.99);
  });

  it("closes again and snaps to exactly shut below the threshold", () => {
    let opening = 1;
    for (let i = 0; i < 1200; i += 1) opening = easeOpening(opening, 0, 1 / 60, false);
    expect(opening).toBe(0);
  });

  it("is frame-rate independent", () => {
    let slow = 0;
    for (let i = 0; i < 30; i += 1) slow = easeOpening(slow, 1, 1 / 30, false);
    let fast = 0;
    for (let i = 0; i < 120; i += 1) fast = easeOpening(fast, 1, 1 / 120, false);
    expect(slow).toBeCloseTo(fast, 5);
  });

  it("jumps straight to the target under reduced motion", () => {
    expect(easeOpening(0, 1, 1 / 60, true)).toBe(1);
    expect(easeOpening(1, 0, 1 / 60, true)).toBe(0);
  });

  it("does not move when it is already there", () => {
    expect(easeOpening(1, 1, 1 / 60, false)).toBe(1);
    expect(easeOpening(0, 0, 1 / 60, false)).toBe(0);
  });
});

describe("doorAngleRad and isDoorOpen", () => {
  it("is zero shut and the configured angle fully open, swinging out (negative about y)", () => {
    expect(doorAngleRad(0)).toBeCloseTo(0);
    expect(doorAngleRad(1)).toBeCloseTo(-degToRad(door.openAngleDeg));
  });

  it("counts a door as open from the configured opening", () => {
    expect(isDoorOpen(door.openedAt)).toBe(true);
    expect(isDoorOpen(door.openedAt - 0.01)).toBe(false);
  });
});

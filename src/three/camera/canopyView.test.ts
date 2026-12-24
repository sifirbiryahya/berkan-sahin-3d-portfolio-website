import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { degToRad } from "@/lib/geometry";

import { canopyRaiseDeg, raisedLookNearerM } from "./canopyView";

const { center, radiusM, clearM, headM, maxElevationDeg } = CAMERA.canopy;
const BASE_DEG = 20;
const ORBIT_M = 25;

/** A spot due north of the roof, `gapM` short of its edge. */
const north = (gapM: number) => ({ x: center.x, z: center.z - radiusM - gapM });
const raiseAt = (gapM: number) => canopyRaiseDeg("none", north(gapM), BASE_DEG, ORBIT_M);

describe("canopyRaiseDeg", () => {
  it("lifts the line of sight over the roof's edge", () => {
    const gapM = 7;
    const elevation = BASE_DEG + raiseAt(gapM);
    expect(headM + gapM * Math.tan(degToRad(elevation))).toBeCloseTo(clearM);
  });

  it("does nothing far from the roof, south of it or beside it", () => {
    expect(raiseAt(20)).toBe(0);
    const south = { x: center.x, z: center.z + radiusM + 2 };
    expect(canopyRaiseDeg("none", south, BASE_DEG, ORBIT_M)).toBe(0);
    const beside = { x: center.x + 10, z: center.z - radiusM - 5 };
    expect(canopyRaiseDeg("none", beside, BASE_DEG, ORBIT_M)).toBe(0);
  });

  it("never goes beyond the highest elevation", () => {
    expect(BASE_DEG + raiseAt(1)).toBeCloseTo(maxElevationDeg);
  });

  it("leaves a camera short of the roof alone", () => {
    expect(canopyRaiseDeg("none", north(12), BASE_DEG, 10)).toBe(0);
  });

  it("leaves rides, vehicles and the balloon game their own views", () => {
    for (const kind of ["riding", "driving", "playing"] as const) {
      expect(canopyRaiseDeg(kind, north(6), BASE_DEG, ORBIT_M)).toBe(0);
    }
  });

  it("comes and goes without a jump along a walk past the roof", () => {
    const step = 0.1;
    for (const asideM of [0, 3, 5.5, 7]) {
      let last = canopyRaiseDeg("none", { x: center.x + asideM, z: 40 }, BASE_DEG, ORBIT_M);
      for (let z = 40; z <= center.z - radiusM - 4; z += step) {
        const next = canopyRaiseDeg("none", { x: center.x + asideM, z }, BASE_DEG, ORBIT_M);
        expect(Math.abs(next - last)).toBeLessThan(1);
        last = next;
      }
    }
  });
});

describe("raisedLookNearerM", () => {
  const focus = { x: 0, y: 0, z: 60 };
  const lookAt = { x: 0, y: 1.5, z: 54 };

  /** The angle between the line of sight and the line from the camera to the focus. */
  function focusAngle(elevationDeg: number, lookZ: number): number {
    const y = ORBIT_M * Math.sin(degToRad(elevationDeg));
    const z = ORBIT_M * Math.cos(degToRad(elevationDeg));
    return Math.atan2(y, z) - Math.atan2(y - lookAt.y, z - (lookZ - focus.z));
  }

  it("keeps the character at the same height of the screen however far the camera rises", () => {
    const flat = focusAngle(BASE_DEG, lookAt.z);
    for (const raise of [0, 5, 15, 35]) {
      const nearer = raisedLookNearerM(focus, lookAt, ORBIT_M, BASE_DEG, raise);
      expect(focusAngle(BASE_DEG + raise, lookAt.z + nearer)).toBeCloseTo(flat);
    }
  });
});

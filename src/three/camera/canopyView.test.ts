import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { CAROUSEL } from "@/config/lunapark/carousel";
import { degToRad } from "@/lib/geometry";

import { canopyRaiseDeg, tiltRaisedLook } from "./canopyView";

const { roofs, headM, maxElevationDeg } = CAMERA.canopy;
const [{ radiusM, x, z }] = roofs;
const center = { x, z };
const PLAYER_RADIUS_M = 0.4;
/** As near to the carousel as one gets from the gate: the rope in front of the kiosk. */
const NEAREST_Z = center.z - CAROUSEL.garden.queue.toM - PLAYER_RADIUS_M;
const BASE_DEG = 20;
const ORBIT_M = 25;

/** A spot due north of the roof, `gapM` short of its edge. */
const north = (gapM: number) => ({ x: center.x, z: center.z - radiusM - gapM });
const raiseAt = (gapM: number) => canopyRaiseDeg("none", north(gapM), BASE_DEG, ORBIT_M);

describe("canopyRaiseDeg", () => {
  it("lifts the line of sight over the rim, the peak and the kiosk all the way to the garden", () => {
    for (let z = center.z - 14; z <= NEAREST_Z; z += 0.5) {
      const slope = Math.tan(
        degToRad(BASE_DEG + canopyRaiseDeg("none", { x: center.x, z }, BASE_DEG, ORBIT_M)),
      );
      for (const roof of roofs) {
        const aside = Math.abs(center.x - roof.x);
        const edgeZ = roof.z - Math.sqrt(roof.radiusM ** 2 - aside ** 2);
        expect(headM + (edgeZ - z) * slope, `${roof.clearM} at ${z}`).toBeGreaterThan(
          roof.clearM - 0.01,
        );
      }
    }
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
    const MAX_STEP_DEG = 1.5;
    for (const asideM of [0, 3, 5.5, 7]) {
      let last = canopyRaiseDeg("none", { x: center.x + asideM, z: 40 }, BASE_DEG, ORBIT_M);
      for (let z = 40; z <= NEAREST_Z; z += step) {
        const next = canopyRaiseDeg("none", { x: center.x + asideM, z }, BASE_DEG, ORBIT_M);
        expect(Math.abs(next - last)).toBeLessThan(MAX_STEP_DEG);
        last = next;
      }
    }
  });
});

describe("tiltRaisedLook", () => {
  const focus = { x: 0, y: 0, z: 60 };
  const { lookAtOffset, distance } = CAMERA;
  const STEP_DEG = 0.1;
  /** The nearest and farthest zoom on a phone held sideways, a wide window and 16:9. */
  const orbits = [distance.min, distance.max].flatMap((far) =>
    [0.8, 0.86, 1].map((fit) => far * fit),
  );

  /** The view after a raise: how far in front it looks, and the focus's angle on the screen. */
  function viewAt(orbitM: number, raiseDeg: number) {
    const lookAt = { x: lookAtOffset.x, y: lookAtOffset.y, z: focus.z + lookAtOffset.z };
    tiltRaisedLook(focus, lookAt, orbitM, BASE_DEG, raiseDeg);
    const elevation = degToRad(BASE_DEG + raiseDeg);
    const y = orbitM * Math.sin(elevation);
    const z = orbitM * Math.cos(elevation);
    const aheadM = z - (lookAt.z - focus.z);
    return { aheadM, focusAngle: Math.atan2(y, z) - Math.atan2(y - lookAt.y, aheadM) };
  }

  it("keeps the character at the same height of the screen and looks ahead at every zoom", () => {
    for (const orbitM of orbits) {
      const flat = viewAt(orbitM, 0);
      expect(flat.aheadM).toBeGreaterThan(0);
      for (let raise = 0; raise <= maxElevationDeg - BASE_DEG; raise += STEP_DEG) {
        const view = viewAt(orbitM, raise);
        expect(view.aheadM).toBeCloseTo(flat.aheadM);
        expect(view.focusAngle).toBeCloseTo(flat.focusAngle);
      }
    }
  });
});

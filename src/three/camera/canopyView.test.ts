import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { CAROUSEL } from "@/config/lunapark/carousel";
import { COASTER, COASTER_LINE } from "@/config/lunapark/coaster";
import { FAIR_PLACES } from "@/config/lunapark/places";
import { degToRad } from "@/lib/geometry";

import { canopyRaiseDeg, tiltRaisedLook } from "./canopyView";

const { roofs, headM, maxElevationDeg } = CAMERA.canopy;
const [{ radiusM, x, z }] = roofs;
const center = { x, z };
/** The first discs are the carousel's: its rim, its peak and the kiosk in its garden. */
const CAROUSEL_ROOFS = 3;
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
      for (const roof of roofs.slice(0, CAROUSEL_ROOFS)) {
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

describe.each(["funhouse", "tent"])("the roof over the %s", (id) => {
  const place = FAIR_PLACES.find((candidate) => candidate.id === id)!;
  const { width, depth } = place.footprint;
  /** As close as a walker gets behind it and beside it. */
  const behindZ = place.z - depth / 2 - PLAYER_RADIUS_M;
  const besideM = width / 2 + PLAYER_RADIUS_M;
  /** The nearest zoom on a phone held sideways, a 16:10 window and a wide one. */
  const orbits = [0.8, 0.96, 1.16].map((fit) => CAMERA.distance.min * fit);
  const raise = (xAt: number, zAt: number, orbitM: number) =>
    canopyRaiseDeg("none", { x: xAt, z: zAt }, BASE_DEG, orbitM);

  it("lifts the close camera over the building for a walker behind it", () => {
    for (const orbitM of orbits) {
      const elevation = degToRad(BASE_DEG + raise(place.x, behindZ, orbitM));
      expect(elevation).toBeCloseTo(degToRad(maxElevationDeg));
      // Where the camera is then over the building, it is high over its walls and roof.
      expect(orbitM * Math.sin(elevation)).toBeGreaterThan(place.heightM * 0.9);
    }
  });

  it("leaves the camera alone for a walker passing its side", () => {
    for (const side of [-1, 1]) {
      for (let zAt = behindZ - 10; zAt <= place.z + depth; zAt += 0.25) {
        for (const orbitM of orbits) {
          expect(raise(place.x + side * besideM, zAt, orbitM)).toBeCloseTo(0);
        }
      }
    }
  });

  it("comes and goes without a jump along a walk behind it", () => {
    const step = 0.1;
    // The end of the disc's chord is its steepest part: quick there, but never a jump.
    const MAX_STEP_DEG = 5;
    for (const orbitM of orbits) {
      let last = raise(place.x - besideM - 1, behindZ, orbitM);
      for (let xAt = place.x - besideM - 1; xAt <= place.x + besideM + 1; xAt += step) {
        const next = raise(xAt, behindZ, orbitM);
        expect(Math.abs(next - last)).toBeLessThan(MAX_STEP_DEG);
        last = next;
      }
    }
  });
});

describe("the roller coaster's bow along the promenade", () => {
  const { northBow } = COASTER;
  /** Where one walks from the square to the gate: north of the fence round the fair. */
  const WALK_Z = 45;
  const WALK_M = { from: -32, to: -4 };
  /** The rails cross the view of a walker at `x` where the line runs this near to that x. */
  const ACROSS_M = 0.6;
  const elevationAt = (x: number) =>
    BASE_DEG + canopyRaiseDeg("none", { x, z: WALK_Z }, BASE_DEG, ORBIT_M);

  it("lifts the line of sight over the rails for whoever walks to the gate", () => {
    const bow = COASTER_LINE.points.filter(
      ({ y, z }) => z < northBow.toZ && y > northBow.fromM + 1,
    );
    expect(bow.length).toBeGreaterThan(0);
    for (const rail of bow) {
      for (const aside of [-ACROSS_M, 0, ACROSS_M]) {
        const x = rail.x + aside;
        const lineY = headM + (rail.z - WALK_Z) * Math.tan(degToRad(elevationAt(x)));
        expect(lineY, `rail at ${rail.x.toFixed(1)}`).toBeGreaterThan(rail.y);
      }
    }
  });

  it("is up before the rails are in the way, so a close camera does not rise through them", () => {
    const NEAR_M = CAMERA.distance.min;
    const RAILS_M = 1;
    /** The camera eases (`canopy.smoothing`): it is where the walker was this far back. */
    const LAG_M = 2;
    for (let x = WALK_M.from; x <= WALK_M.to; x += 0.25) {
      const raise = canopyRaiseDeg("none", { x: x + LAG_M, z: WALK_Z }, BASE_DEG, NEAR_M);
      const elevation = degToRad(BASE_DEG + raise);
      const eye = { y: NEAR_M * Math.sin(elevation), z: WALK_Z + NEAR_M * Math.cos(elevation) };
      const nearest = Math.min(
        ...COASTER_LINE.points.map((rail) =>
          Math.hypot(rail.x - x, rail.y - eye.y, rail.z - eye.z),
        ),
      );
      expect(nearest, `at ${x}`).toBeGreaterThan(RAILS_M);
    }
  });

  it("comes and goes without a jump along the promenade", () => {
    const step = 0.1;
    const MAX_STEP_DEG = 2;
    let last = elevationAt(WALK_M.to);
    expect(last).toBe(BASE_DEG);
    for (let x = WALK_M.to; x >= WALK_M.from; x -= step) {
      const next = elevationAt(x);
      expect(Math.abs(next - last), `at ${x.toFixed(1)}`).toBeLessThan(MAX_STEP_DEG);
      last = next;
    }
    expect(last).toBe(BASE_DEG);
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

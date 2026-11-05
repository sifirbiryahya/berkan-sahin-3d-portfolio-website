import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { SPAWN_POINT } from "@/config/world";

import {
  cameraOffset,
  clamp,
  clampFollowTarget,
  damp,
  distanceForAspect,
  elevationForDistance,
  lookAtShiftX,
  wheelPixels,
  rigPose,
  writeRigPose,
  zoomDistance,
} from "./rigMath";

const START = CAMERA.distance.default;

describe("zoomDistance", () => {
  it("zooms by the configured step per wheel notch", () => {
    expect(zoomDistance(START, 1)).toBeCloseTo(START + CAMERA.wheelZoomStep);
    expect(zoomDistance(START, -2)).toBeCloseTo(START - 2 * CAMERA.wheelZoomStep);
  });

  it("never leaves the allowed range", () => {
    expect(zoomDistance(CAMERA.distance.max, 100)).toBe(CAMERA.distance.max);
    expect(zoomDistance(CAMERA.distance.min, -100)).toBe(CAMERA.distance.min);
  });
});

describe("elevationForDistance", () => {
  it("is lowest zoomed in and highest zoomed out, and grows in between", () => {
    expect(elevationForDistance(CAMERA.distance.min)).toBeCloseTo(
      CAMERA.elevationDeg.atMinDistance,
    );
    expect(elevationForDistance(CAMERA.distance.max)).toBeCloseTo(
      CAMERA.elevationDeg.atMaxDistance,
    );
    const middle = elevationForDistance((CAMERA.distance.min + CAMERA.distance.max) / 2);
    expect(middle).toBeGreaterThan(CAMERA.elevationDeg.atMinDistance);
    expect(middle).toBeLessThan(CAMERA.elevationDeg.atMaxDistance);
  });

  it("clamps outside the range", () => {
    expect(elevationForDistance(0)).toBeCloseTo(CAMERA.elevationDeg.atMinDistance);
    expect(elevationForDistance(1000)).toBeCloseTo(CAMERA.elevationDeg.atMaxDistance);
  });
});

describe("distanceForAspect", () => {
  it("keeps the distance on landscape screens", () => {
    expect(distanceForAspect(14, 16 / 9)).toBe(14);
    expect(distanceForAspect(14, 21 / 9)).toBe(14);
  });

  it("backs off on portrait screens, up to the configured maximum", () => {
    expect(distanceForAspect(14, 1)).toBeCloseTo(14 * (CAMERA.referenceAspect / 1));
    expect(distanceForAspect(10, 9 / 19)).toBeCloseTo(10 * CAMERA.portraitScaleMax);
  });
});

describe("cameraOffset", () => {
  it("azimuth 0 puts the camera south of the target (+z), above it", () => {
    const offset = cameraOffset(10, 30, 0);
    expect(offset.x).toBeCloseTo(0);
    expect(offset.y).toBeCloseTo(5);
    expect(offset.z).toBeCloseTo(Math.cos((30 * Math.PI) / 180) * 10);
  });

  it("is exactly the orbit distance away from the target", () => {
    for (const [distance, elevation, azimuth] of [
      [9, 26, 0],
      [14, 31, 40],
      [24, 38, -75],
    ] as const) {
      const o = cameraOffset(distance, elevation, azimuth);
      expect(Math.hypot(o.x, o.y, o.z)).toBeCloseTo(distance);
    }
  });
});

describe("damp", () => {
  it("moves towards the target without overshooting", () => {
    const next = damp(0, 10, 5, 1 / 60);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(10);
  });

  it("is frame-rate independent: 60 steps of 1/60 s equal 30 steps of 1/30 s", () => {
    let at60 = 0;
    for (let i = 0; i < 60; i += 1) at60 = damp(at60, 10, 5, 1 / 60);
    let at30 = 0;
    for (let i = 0; i < 30; i += 1) at30 = damp(at30, 10, 5, 1 / 30);
    expect(at60).toBeCloseTo(at30, 6);
  });

  it("does not move when the time step is zero", () => {
    expect(damp(3, 10, 5, 0)).toBe(3);
  });
});

describe("rigPose", () => {
  it("looks at a point a little above and ahead of the target", () => {
    const pose = rigPose(SPAWN_POINT, CAMERA.distance.default, 16 / 9);
    expect(pose.lookAt).toEqual({
      x: SPAWN_POINT.x + CAMERA.lookAtOffset.x,
      y: SPAWN_POINT.y + CAMERA.lookAtOffset.y,
      z: SPAWN_POINT.z + CAMERA.lookAtOffset.z,
    });
  });

  it("places the camera behind (south of) and above the target", () => {
    const pose = rigPose(SPAWN_POINT, CAMERA.distance.default, 16 / 9);
    expect(pose.position.z).toBeGreaterThan(SPAWN_POINT.z);
    expect(pose.position.y).toBeGreaterThan(SPAWN_POINT.y);
    expect(pose.position.x).toBeCloseTo(SPAWN_POINT.x);
  });

  it("zooming out raises and pulls back the camera", () => {
    const near = rigPose(SPAWN_POINT, CAMERA.distance.min, 16 / 9);
    const far = rigPose(SPAWN_POINT, CAMERA.distance.max, 16 / 9);
    expect(far.position.y).toBeGreaterThan(near.position.y);
    expect(far.position.z).toBeGreaterThan(near.position.z);
  });
});

describe("lookAtShiftX", () => {
  it("is the full shift on landscape screens and shrinks on portrait screens", () => {
    expect(lookAtShiftX(16 / 9)).toBeCloseTo(CAMERA.lookAtOffset.x);
    expect(lookAtShiftX(21 / 9)).toBeCloseTo(CAMERA.lookAtOffset.x);
    expect(lookAtShiftX(9 / 19)).toBeLessThan(CAMERA.lookAtOffset.x / 3);
    expect(lookAtShiftX(9 / 19)).toBeGreaterThan(0);
  });
});

describe("clamp", () => {
  it("limits a value to a range", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
});

describe("writeRigPose", () => {
  it("gives the same pose as rigPose without allocating a new one", () => {
    const out = { position: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } };
    for (const aspect of [16 / 9, 9 / 19]) {
      for (const zoom of [CAMERA.distance.min, CAMERA.distance.default, CAMERA.distance.max]) {
        const result = writeRigPose(SPAWN_POINT, zoom, aspect, out);
        expect(result).toBe(out);
        expect(out).toEqual(rigPose(SPAWN_POINT, zoom, aspect));
      }
    }
  });
});

describe("clampFollowTarget", () => {
  const bounds = { minX: -20, maxX: 22, minZ: -26, maxZ: 26 };

  it("leaves a point inside the inset bounds alone", () => {
    const out = { x: 0, z: 0 };
    expect(clampFollowTarget({ x: 3, z: -4 }, bounds, 2, out)).toBe(out);
    expect(out).toEqual({ x: 3, z: -4 });
  });

  it("pulls a point back to the inset edge on each axis independently", () => {
    const out = { x: 0, z: 0 };
    clampFollowTarget({ x: 99, z: -99 }, bounds, 2, out);
    expect(out).toEqual({ x: 20, z: -24 });
    clampFollowTarget({ x: -99, z: 99 }, bounds, 2, out);
    expect(out).toEqual({ x: -18, z: 24 });
  });

  it("collapses to the centre when the inset leaves no room", () => {
    const out = { x: 0, z: 0 };
    clampFollowTarget({ x: 5, z: 5 }, { minX: 0, maxX: 4, minZ: 0, maxZ: 4 }, 3, out);
    expect(out).toEqual({ x: 2, z: 2 });
  });
});

describe("wheelPixels", () => {
  it("passes pixel deltas through and scales lines and pages to pixels", () => {
    expect(wheelPixels(100, 0)).toBe(100);
    expect(wheelPixels(3, 1)).toBe(3 * CAMERA.wheelLinePixels);
    expect(wheelPixels(1, 2)).toBe(CAMERA.wheelPagePixels);
    expect(wheelPixels(-120, 0)).toBe(-120);
  });
});

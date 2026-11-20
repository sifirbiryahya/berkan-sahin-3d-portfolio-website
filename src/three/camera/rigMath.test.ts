import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { SPAWN_POINT } from "@/config/world";

import {
  applyDolly,
  aspectOrPrevious,
  cameraOffset,
  clamp,
  clampFollowTarget,
  damp,
  dollyGoal,
  elevationForDistance,
  lookAheadZ,
  lookAtShiftX,
  portraitBlend,
  rigPose,
  type RigPose,
  writeRigPose,
} from "./rigMath";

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

describe("the fit scale", () => {
  it("multiplies the orbit distance, not the elevation", () => {
    const plain = rigPose(SPAWN_POINT, CAMERA.distance.default, 16 / 9);
    const far = rigPose(SPAWN_POINT, CAMERA.distance.default, 16 / 9, 2);
    const offset = (pose: RigPose) =>
      Math.hypot(
        pose.position.x - SPAWN_POINT.x,
        pose.position.y - SPAWN_POINT.y,
        pose.position.z - SPAWN_POINT.z,
      );
    expect(offset(far)).toBeCloseTo(2 * offset(plain));
    expect((far.position.y - SPAWN_POINT.y) / (far.position.z - SPAWN_POINT.z)).toBeCloseTo(
      (plain.position.y - SPAWN_POINT.y) / (plain.position.z - SPAWN_POINT.z),
    );
    expect(far.lookAt).toEqual(plain.lookAt);
  });
});

describe("writeRigPose", () => {
  it("gives the same pose as rigPose without allocating a new one", () => {
    const out = { position: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } };
    for (const aspect of [16 / 9, 9 / 19]) {
      for (const zoom of [CAMERA.distance.min, CAMERA.distance.default, CAMERA.distance.max]) {
        const result = writeRigPose(SPAWN_POINT, zoom, aspect, out, 1.7);
        expect(result).toBe(out);
        expect(out).toEqual(rigPose(SPAWN_POINT, zoom, aspect, 1.7));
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

describe("the dolly towards a door", () => {
  const config = {
    standoffM: 2,
    eyeHeightM: 1.5,
    lookHeightM: 1,
    approachM: 6,
    controlHeightM: 4,
  };
  const doorPoint = { x: -12, y: 0, z: -5 };
  const yawDeg = 90; // faces +x
  const goal = dollyGoal(doorPoint, yawDeg, config);

  const start = (): RigPose => ({
    position: { x: 0, y: 8, z: 28 },
    lookAt: { x: 7, y: 3, z: -10 },
  });

  it("ends in front of the door, at eye height, looking at its middle", () => {
    expect(goal.position.x).toBeCloseTo(-10);
    expect(goal.position.y).toBeCloseTo(1.5);
    expect(goal.position.z).toBeCloseTo(-5);
    expect(goal.lookAt).toEqual({ x: -12, y: 1, z: -5 });
  });

  it("leaves the follow camera alone at 0 and lands exactly on the goal at 1", () => {
    const untouched = start();
    applyDolly(untouched, 0, goal);
    expect(untouched).toEqual(start());

    const landed = start();
    applyDolly(landed, 1, goal);
    expect(landed.position.x).toBeCloseTo(goal.position.x);
    expect(landed.position.y).toBeCloseTo(goal.position.y);
    expect(landed.position.z).toBeCloseTo(goal.position.z);
    expect(landed.lookAt.x).toBeCloseTo(goal.lookAt.x);
    expect(landed.lookAt.z).toBeCloseTo(goal.lookAt.z);
  });

  it("clamps an amount outside 0..1", () => {
    const past = start();
    applyDolly(past, 3, goal);
    const end = start();
    applyDolly(end, 1, goal);
    expect(past).toEqual(end);
    const before = start();
    applyDolly(before, -2, goal);
    expect(before).toEqual(start());
  });

  it("comes closer to the door all the way (never backs off on the way in)", () => {
    let previous = Infinity;
    for (let i = 0; i <= 50; i += 1) {
      const pose = start();
      applyDolly(pose, i / 50, goal);
      const distance = Math.hypot(
        pose.position.x - doorPoint.x,
        pose.position.y - 1,
        pose.position.z - doorPoint.z,
      );
      expect(distance).toBeLessThanOrEqual(previous + 1e-9);
      previous = distance;
    }
  });

  it("makes the last stretch run along the door's normal, away from the house", () => {
    const near = start();
    applyDolly(near, 0.97, goal);
    // Still on the door's side: x grows towards +x (the way the door faces) while z is near the door's.
    expect(near.position.x).toBeGreaterThan(doorPoint.x);
    expect(Math.abs(near.position.z - doorPoint.z)).toBeLessThan(2);
  });
});

describe("the portrait view", () => {
  it("has no blend on a landscape screen and a full one on a phone held upright", () => {
    expect(portraitBlend(16 / 9)).toBe(0);
    expect(portraitBlend(21 / 9)).toBe(0);
    expect(portraitBlend(CAMERA.portrait.fullAspect)).toBe(1);
    expect(portraitBlend(0.3)).toBe(1);
    expect(portraitBlend(1)).toBeGreaterThan(0);
    expect(portraitBlend(1)).toBeLessThan(1);
  });

  it("looks down more steeply and less far ahead as the screen gets narrower", () => {
    const landscape = elevationForDistance(CAMERA.distance.default, 16 / 9);
    const phone = elevationForDistance(CAMERA.distance.default, CAMERA.portrait.fullAspect);
    expect(phone - landscape).toBeCloseTo(CAMERA.portrait.elevationBoostDeg);
    expect(lookAheadZ(16 / 9)).toBe(CAMERA.lookAtOffset.z);
    expect(lookAheadZ(CAMERA.portrait.fullAspect)).toBeCloseTo(
      CAMERA.lookAtOffset.z * CAMERA.portrait.lookAheadShare,
    );
  });
});

describe("aspectOrPrevious", () => {
  it("is the width over the height of a real canvas", () => {
    expect(aspectOrPrevious(800, 400, 1)).toBe(2);
  });

  it("keeps the previous aspect for a collapsed or broken size", () => {
    for (const [width, height] of [
      [0, 0],
      [800, 0],
      [0, 600],
      [Number.NaN, 600],
      [800, Number.NaN],
      [-5, 600],
      [800, -5],
      [Infinity, 600],
    ] as const) {
      expect(aspectOrPrevious(width, height, 1.25)).toBe(1.25);
    }
  });
});

describe("the elevation shift of a ride", () => {
  it("lowers the camera over the same target without changing its orbit distance", () => {
    const plain = rigPose(SPAWN_POINT, CAMERA.distance.default, 16 / 9);
    const lowered = rigPose(SPAWN_POINT, CAMERA.distance.default, 16 / 9, 1, -5);
    expect(lowered.position.y).toBeLessThan(plain.position.y);
    const reach = (pose: RigPose) =>
      Math.hypot(
        pose.position.x - SPAWN_POINT.x,
        pose.position.y - SPAWN_POINT.y,
        pose.position.z - SPAWN_POINT.z,
      );
    expect(reach(lowered)).toBeCloseTo(reach(plain));
    expect(lowered.lookAt).toEqual(plain.lookAt);
  });

  it("is the camera's elevation at the carousel's own value when it is eased all the way", () => {
    const { elevationDeg } = CAMERA.ride.byRide.carousel;
    expect(elevationDeg).toBeDefined();
    const base = elevationForDistance(CAMERA.distance.default);
    const pose = rigPose(
      SPAWN_POINT,
      CAMERA.distance.default,
      16 / 9,
      1,
      (elevationDeg ?? 0) - base,
    );
    const rise = pose.position.y - SPAWN_POINT.y;
    const run = Math.hypot(pose.position.x - SPAWN_POINT.x, pose.position.z - SPAWN_POINT.z);
    expect((Math.atan2(rise, run) * 180) / Math.PI).toBeCloseTo(elevationDeg ?? 0);
  });

  it("is asked for by the carousel alone, and sits below the walking camera's lowest", () => {
    expect(CAMERA.ride.byRide.wheel.elevationDeg).toBeUndefined();
    expect(CAMERA.ride.byRide.ship.elevationDeg).toBeUndefined();
    expect(CAMERA.ride.byRide.carousel.elevationDeg).toBeLessThan(
      CAMERA.elevationDeg.atMinDistance,
    );
  });
});

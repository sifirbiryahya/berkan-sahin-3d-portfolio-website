import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { CHARACTER } from "@/config/character";
import { houseClickHeightM } from "@/config/navigation";
import { HOUSES } from "@/config/routes";
import { HOUSE_PLACEMENTS, SPAWN_POINT } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { fitScaleForAspect, framesHouses, isUsableAspect, solveFitScale } from "./framing";
import { rigPose } from "./rigMath";

/** The phone and laptop screens of the brief. */
const SCREENS = [
  [360, 800],
  [390, 844],
  [393, 727],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1440, 810],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
] as const;

function aspectsFrom(low: number, high: number, steps: number): number[] {
  return Array.from({ length: steps + 1 }, (_, i) => low + ((high - low) * i) / steps);
}

function cameraFor(aspect: number, scale: number): PerspectiveCamera {
  const pose = rigPose(SPAWN_POINT, CAMERA.distance.default, aspect, scale);
  const camera = new PerspectiveCamera(CAMERA.fovDeg, aspect, CAMERA.near, CAMERA.far);
  camera.position.set(pose.position.x, pose.position.y, pose.position.z);
  camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
  camera.updateMatrixWorld();
  return camera;
}

/** Projects the footprint corners (ground and roof) of every house through a real three.js camera. */
function projectedHouses(aspect: number, scale: number) {
  const camera = cameraFor(aspect, scale);
  const found: { id: string; x: number; y: number; z: number }[] = [];
  for (const { id } of HOUSES) {
    const { position, yawDeg, footprint } = HOUSE_PLACEMENTS[id];
    const yaw = degToRad(yawDeg);
    for (const height of [0, houseClickHeightM(id)]) {
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        const lx = (sx * footprint.width) / 2;
        const lz = (sz * footprint.depth) / 2;
        const point = new Vector3(
          position.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
          height,
          position.z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
        ).project(camera);
        found.push({ id, x: point.x, y: point.y, z: point.z });
      }
    }
  }
  return found;
}

describe("solveFitScale", () => {
  it("is the smallest scale for a very wide screen and grows as the screen narrows", () => {
    expect(solveFitScale(3)).toBe(CAMERA.fit.minScale);
    let previous = 0;
    for (const aspect of aspectsFrom(1.8, 0.4, 14)) {
      const scale = solveFitScale(aspect);
      expect(scale).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = scale;
    }
    expect(previous).toBeLessThanOrEqual(CAMERA.fit.maxScale);
  });

  it("is about 1 at 16:9: the default distance is the 16:9 fit", () => {
    expect(solveFitScale(16 / 9)).toBeGreaterThan(0.97);
    expect(solveFitScale(16 / 9)).toBeLessThan(1.03);
  });

  it("is the smallest scale that works: a little less leaves a house out", () => {
    for (const aspect of [0.46, 0.75, 1.6]) {
      const scale = solveFitScale(aspect);
      const at = (factor: number) =>
        framesHouses(rigPose(SPAWN_POINT, CAMERA.distance.default, aspect, scale * factor), aspect);
      expect(at(1.001)).toBe(true);
      expect(at(0.97)).toBe(false);
    }
  });
});

describe("every house is in the picture at the default zoom", () => {
  it("for every aspect from 0.4 to 1.8 (checked with a real three.js camera)", () => {
    const limit = 1 - Math.min(CAMERA.fit.marginX, CAMERA.fit.marginTop) + 1e-6;
    for (const aspect of aspectsFrom(0.4, 1.8, 28)) {
      const scale = solveFitScale(aspect);
      for (const point of projectedHouses(aspect, scale)) {
        const where = `${point.id} at aspect ${aspect}`;
        expect(point.z, where).toBeLessThan(1);
        expect(Math.abs(point.x), where).toBeLessThanOrEqual(limit);
        expect(point.y, where).toBeLessThanOrEqual(limit);
        expect(point.y, where).toBeGreaterThanOrEqual(-1);
      }
    }
  });

  it("at the screens of the brief, with the bar of the square (6.5rem) below the houses", () => {
    const barHeightPx = 104;
    for (const [width, height] of SCREENS) {
      const aspect = width / height;
      const points = projectedHouses(aspect, fitScaleForAspect(aspect));
      expect(points.every((p) => Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1)).toBe(true);
      const barTop = -1 + (2 * barHeightPx) / height;
      expect(Math.min(...points.map((p) => p.y)), `${width}x${height}`).toBeGreaterThan(barTop);
    }
  });
});

describe("fitScaleForAspect", () => {
  it("gives the solved scale and reuses it for a tiny change of aspect", () => {
    const first = fitScaleForAspect(0.7);
    expect(first).toBeCloseTo(solveFitScale(0.7));
    expect(fitScaleForAspect(0.7 + CAMERA.fit.aspectEpsilon / 10)).toBe(first);
    expect(fitScaleForAspect(1.4)).not.toBe(first);
  });
});

describe("a broken aspect ratio (a zero-sized canvas)", () => {
  it("is not usable, and frames nothing", () => {
    for (const aspect of [Number.NaN, 0, -1, Infinity, -Infinity]) {
      expect(isUsableAspect(aspect)).toBe(false);
      expect(framesHouses(rigPose(SPAWN_POINT, CAMERA.distance.default, 1.5, 1), aspect)).toBe(
        false,
      );
    }
    expect(isUsableAspect(0.46)).toBe(true);
  });

  it("solves to a finite scale inside the limits", () => {
    for (const aspect of [Number.NaN, 0, -3, Infinity]) {
      const scale = solveFitScale(aspect);
      expect(Number.isFinite(scale)).toBe(true);
      expect(scale).toBeGreaterThanOrEqual(CAMERA.fit.minScale);
      expect(scale).toBeLessThanOrEqual(CAMERA.fit.maxScale);
    }
    expect(solveFitScale(Number.NaN)).toBe(CAMERA.fit.maxScale);
    expect(solveFitScale(Infinity)).toBe(CAMERA.fit.minScale);
  });

  it("fitScaleForAspect keeps the last answer and does not poison the cache", () => {
    const good = fitScaleForAspect(0.6);
    for (const aspect of [Number.NaN, 0, Infinity]) expect(fitScaleForAspect(aspect)).toBe(good);
    // The next real aspect still solves.
    expect(fitScaleForAspect(1.6)).toBeCloseTo(solveFitScale(1.6));
  });
});

describe("the character on a laptop", () => {
  function heightShare(width: number, height: number): number {
    const aspect = width / height;
    const camera = cameraFor(aspect, fitScaleForAspect(aspect));
    const feet = new Vector3(SPAWN_POINT.x, 0, SPAWN_POINT.z).project(camera);
    const head = new Vector3(
      SPAWN_POINT.x,
      CHARACTER.body.heightM * CHARACTER.scale,
      SPAWN_POINT.z,
    ).project(camera);
    return (head.y - feet.y) / 2;
  }

  it("is almost a tenth of the screen height on 16:10 and over a tenth on 16:9, houses still all in", () => {
    expect(heightShare(1440, 900)).toBeGreaterThan(0.095);
    expect(heightShare(1440, 810)).toBeGreaterThan(0.105);
  });

  it("is much smaller on a phone held upright (the beacon marks it there)", () => {
    expect(heightShare(390, 844)).toBeLessThan(0.04);
  });
});

import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { NAV, NAV_OBSTACLES, WALK_BOUNDS } from "@/config/navigation";
import { GROUND_SAMPLES, GROUND_Y, SPAWN_POINT } from "@/config/world";

import { fitScaleForAspect } from "../camera/framing";
import { rigPose } from "../camera/rigMath";
import { distanceToNearest } from "../navigation/shapes";

const SCREENS = [
  [360, 800],
  [390, 844],
  [393, 727],
  [768, 1024],
  [1280, 720],
  [1440, 810],
  [1440, 900],
] as const;
const BAR_HEIGHT_PX = 104;
/** The heading panel and the gear take the top of the picture. */
const TOP_RESERVE_PX = 130;

describe("the named ground samples tests click on", () => {
  const samples = Object.entries(GROUND_SAMPLES);

  it("lie on the ground, inside the walkable area and clear of every obstacle", () => {
    for (const [name, point] of samples) {
      expect(point.y, name).toBe(GROUND_Y);
      expect(point.x, name).toBeGreaterThan(WALK_BOUNDS.minX);
      expect(point.x, name).toBeLessThan(WALK_BOUNDS.maxX);
      expect(point.z, name).toBeGreaterThan(WALK_BOUNDS.minZ);
      expect(point.z, name).toBeLessThan(WALK_BOUNDS.maxZ);
      expect(distanceToNearest(point, NAV_OBSTACLES), name).toBeGreaterThan(NAV.agent.radiusM * 2);
    }
  });

  it("are on the screen, clear of the bar and the heading, on every screen of the brief", () => {
    for (const [width, height] of SCREENS) {
      const aspect = width / height;
      const pose = rigPose(SPAWN_POINT, CAMERA.distance.default, aspect, fitScaleForAspect(aspect));
      const camera = new PerspectiveCamera(CAMERA.fovDeg, aspect, CAMERA.near, CAMERA.far);
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
      camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
      camera.updateMatrixWorld();
      for (const [name, point] of samples) {
        const ndc = new Vector3(point.x, point.y, point.z).project(camera);
        const x = ((ndc.x + 1) / 2) * width;
        const y = ((1 - ndc.y) / 2) * height;
        const where = `${name} at ${width}x${height}: (${Math.round(x)}, ${Math.round(y)})`;
        expect(x, where).toBeGreaterThan(0);
        expect(x, where).toBeLessThan(width);
        expect(y, where).toBeGreaterThan(TOP_RESERVE_PX);
        expect(y, where).toBeLessThan(height - BAR_HEIGHT_PX);
      }
    }
  });
});

import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { SPAWN_POINT, WORLD_HOUSE_LIST } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { rigPose } from "../camera/rigMath";
import { doorEntryPose } from "./spawn";

/** Cosine of the angle between a door's facing and the view from the door to the camera: 0.5 = 60 degrees. */
const MIN_DOOR_VISIBILITY = 0.5;
/** No house may crowd the lens at the start (metres on the ground from the camera). */
const MIN_HOUSE_CAMERA_DISTANCE_M = 20;

const camera = rigPose(SPAWN_POINT, CAMERA.distance.default, CAMERA.referenceAspect).position;

function doorVisibility(
  camera: { x: number; z: number },
  house: (typeof WORLD_HOUSE_LIST)[number],
): number {
  const toCamera = { x: camera.x - house.doorPoint.x, z: camera.z - house.doorPoint.z };
  const facing = { x: Math.sin(degToRad(house.yawDeg)), z: Math.cos(degToRad(house.yawDeg)) };
  return (facing.x * toCamera.x + facing.z * toCamera.z) / Math.hypot(toCamera.x, toCamera.z);
}

describe("the square as the camera sees it at the start", () => {
  it.each(WORLD_HOUSE_LIST.map((house) => house.id))(
    "%s: the door is turned to the camera, not edge-on or away",
    (id) => {
      const house = WORLD_HOUSE_LIST.find((candidate) => candidate.id === id);
      expect(house).toBeDefined();
      if (house) expect(doorVisibility(camera, house)).toBeGreaterThanOrEqual(MIN_DOOR_VISIBILITY);
    },
  );

  it("keeps every house away from the lens", () => {
    for (const house of WORLD_HOUSE_LIST) {
      const distance = Math.hypot(camera.x - house.position.x, camera.z - house.position.z);
      expect(distance, house.id).toBeGreaterThanOrEqual(MIN_HOUSE_CAMERA_DISTANCE_M);
    }
  });

  it("keeps the doors visible when the character stands in front of them (the camera follows)", () => {
    for (const house of WORLD_HOUSE_LIST) {
      const { point } = doorEntryPose(house.id);
      const there = rigPose(
        { x: point.x, y: 0, z: point.z },
        CAMERA.distance.default,
        CAMERA.referenceAspect,
      ).position;
      expect(doorVisibility(there, house), house.id).toBeGreaterThan(0);
    }
  });
});

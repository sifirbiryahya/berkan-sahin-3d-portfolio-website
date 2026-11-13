import { describe, expect, it } from "vitest";

import { ROOM_WINDOW_VIEW } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";
import { WORLD_HOUSES } from "@/config/world";
import { degToRad, pointAhead } from "@/lib/geometry";

import { windowViewPose } from "./windowViewPose";

const BACK = -ROOM_SHELL.depth / 2;
/** A window in the middle of the back wall faces into the room: +z. */
const INTO_ROOM = { x: 0, z: 1 };

describe("windowViewPose", () => {
  it.each(["cv", "about", "posts", "contact"] as const)(
    "%s: a back-wall window looks out behind the house, just outside its back wall",
    (id) => {
      const house = WORLD_HOUSES[id];
      const pose = windowViewPose(id, { x: 0, y: 1.9, z: BACK }, INTO_ROOM);
      // Straight behind the house's middle: half its depth and the step outside, backwards.
      const behind = pointAhead(
        house.position,
        house.yawDeg,
        -(house.footprint.depth / 2 + ROOM_WINDOW_VIEW.outsideM),
      );

      expect(pose.position.x).toBeCloseTo(behind.x, 6);
      expect(pose.position.z).toBeCloseTo(behind.z, 6);
      expect(pose.position.y).toBeCloseTo(1.9 + ROOM_WINDOW_VIEW.liftM, 6);
      expect(pose.yawRad).toBeCloseTo(degToRad(house.yawDeg), 6);
    },
  );

  it("moves along the back wall with the window, scaled to the house", () => {
    const house = WORLD_HOUSES.cv;
    const middle = windowViewPose("cv", { x: 0, y: 1.9, z: BACK }, INTO_ROOM);
    const right = windowViewPose("cv", { x: ROOM_SHELL.width / 2, y: 1.9, z: BACK }, INTO_ROOM);

    expect(
      Math.hypot(right.position.x - middle.position.x, right.position.z - middle.position.z),
    ).toBeCloseTo(house.footprint.width / 2, 6);
  });

  it("steps out of a side wall to the side", () => {
    const house = WORLD_HOUSES.about; // yaw 0: the room's frame is the world's
    const pose = windowViewPose(
      "about",
      { x: -ROOM_SHELL.width / 2, y: 1.9, z: 0 },
      { x: 1, z: 0 },
    );

    expect(pose.position.x).toBeCloseTo(
      house.position.x - house.footprint.width / 2 - ROOM_WINDOW_VIEW.outsideM,
      6,
    );
    expect(pose.position.z).toBeCloseTo(house.position.z, 6);
  });
});

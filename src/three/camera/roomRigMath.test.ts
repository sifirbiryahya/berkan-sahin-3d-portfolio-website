import { describe, expect, it } from "vitest";

import { ROOM_CAMERA } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";

import { projectToScreen } from "../builders/roomLayout";
import {
  fitRoomDistance,
  mixPose,
  roomCorners,
  viewFrame,
  writeRoomRigPose,
  writeScreenFocusPose,
  zoomInShare,
} from "./roomRigMath";

const FOV = 48;
const TOLERANCE = 1e-6;
const corners = roomCorners(ROOM_SHELL);
const newPose = () => ({ position: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } });

function orbit(pose: ReturnType<typeof newPose>): number {
  return Math.hypot(
    pose.position.x - pose.lookAt.x,
    pose.position.y - pose.lookAt.y,
    pose.position.z - pose.lookAt.z,
  );
}

describe("roomCorners", () => {
  it("lists the eight corners of the room's box", () => {
    expect(corners).toHaveLength(8);
    expect(new Set(corners.map((corner) => `${corner.x},${corner.y},${corner.z}`)).size).toBe(8);
  });
});

describe("fitRoomDistance", () => {
  it.each([16 / 9, 4 / 3, 1, 390 / 700])("shows every corner at aspect %s", (aspect) => {
    const distance = fitRoomDistance(aspect, FOV, corners);
    const pose = writeRoomRigPose({ x: 0, z: 0 }, 0, distance, newPose());
    const camera = { position: pose.position, target: pose.lookAt, fovDeg: FOV };

    for (const corner of corners) {
      const screen = projectToScreen(camera, aspect, corner);
      expect(screen).not.toBeNull();
      expect(screen?.x).toBeGreaterThanOrEqual(ROOM_CAMERA.marginShare - TOLERANCE);
      expect(screen?.x).toBeLessThanOrEqual(1 - ROOM_CAMERA.marginShare + TOLERANCE);
      expect(screen?.y).toBeGreaterThanOrEqual(ROOM_CAMERA.marginShare - TOLERANCE);
      expect(screen?.y).toBeLessThanOrEqual(1 - ROOM_CAMERA.marginShare + TOLERANCE);
    }
  });

  it("backs off on a narrow screen and never leaves its limits", () => {
    const wide = fitRoomDistance(16 / 9, FOV, corners);
    const narrow = fitRoomDistance(390 / 700, FOV, corners);

    expect(narrow).toBeGreaterThan(wide);
    expect(wide).toBeGreaterThanOrEqual(ROOM_CAMERA.distance.min);
    expect(fitRoomDistance(0.05, FOV, corners)).toBe(ROOM_CAMERA.distance.max);
  });

  it("stops at the nearest limit when everything fits there already", () => {
    const point = [{ x: 0, y: 1, z: 0 }];

    expect(fitRoomDistance(16 / 9, FOV, point)).toBe(ROOM_CAMERA.distance.min);
  });

  it("is as near as it can be: a little closer cuts a corner off", () => {
    const aspect = 16 / 9;
    const distance = fitRoomDistance(aspect, FOV, corners);
    const pose = writeRoomRigPose({ x: 0, z: 0 }, 0, distance * 0.97, newPose());
    const camera = { position: pose.position, target: pose.lookAt, fovDeg: FOV };
    const cut = corners.some((corner) => {
      const screen = projectToScreen(camera, aspect, corner);
      return (
        screen === null ||
        screen.x < ROOM_CAMERA.marginShare ||
        screen.x > 1 - ROOM_CAMERA.marginShare ||
        screen.y < ROOM_CAMERA.marginShare ||
        screen.y > 1 - ROOM_CAMERA.marginShare
      );
    });

    expect(cut).toBe(true);
  });
});

describe("writeRoomRigPose", () => {
  const player = { x: 3, z: -2 };

  it("rests on the room's own look-at point with the whole room in view", () => {
    const pose = writeRoomRigPose(player, 0, 20, newPose());

    expect(pose.lookAt).toEqual(ROOM_CAMERA.lookAt);
    expect(pose.position.x).toBeCloseTo(ROOM_CAMERA.lookAt.x);
    expect(pose.position.z).toBeGreaterThan(pose.lookAt.z);
    expect(pose.position.y).toBeGreaterThan(pose.lookAt.y);
    expect(orbit(pose)).toBeCloseTo(20);
  });

  it("follows the character and comes closer when zoomed in", () => {
    const pose = writeRoomRigPose(player, 1, 20, newPose());

    expect(pose.lookAt.x).toBeCloseTo(player.x);
    expect(pose.lookAt.z).toBeCloseTo(player.z);
    expect(pose.lookAt.y).toBeCloseTo(ROOM_CAMERA.followHeightM);
    expect(orbit(pose)).toBeCloseTo(20 * ROOM_CAMERA.minZoomShare);
  });

  it("clamps the zoom share", () => {
    expect(writeRoomRigPose(player, 5, 20, newPose())).toEqual(
      writeRoomRigPose(player, 1, 20, newPose()),
    );
  });
});

describe("zoomInShare", () => {
  it("maps the zoom goal onto 0 (out) to 1 (in)", () => {
    expect(zoomInShare(40, 12, 40)).toBe(0);
    expect(zoomInShare(12, 12, 40)).toBe(1);
    expect(zoomInShare(26, 12, 40)).toBeCloseTo(0.5);
    expect(zoomInShare(99, 12, 40)).toBe(0);
    expect(zoomInShare(5, 5, 5)).toBe(0);
  });
});

describe("viewFrame", () => {
  it("is the canvas when nothing covers it", () => {
    const frame = viewFrame(1440, 900, { left: 0, top: 0, right: 0, bottom: 0 }, 0.3);

    expect(frame.width).toBe(1440);
    expect(frame.height).toBe(900);
    expect(frame.offsetX).toBeCloseTo(0);
    expect(frame.offsetY).toBeCloseTo(0);
  });

  it("is the part beside a sidebar and above a bottom bar", () => {
    const frame = viewFrame(1440, 900, { left: 288, top: 0, right: 0, bottom: 80 }, 0.3);

    expect(frame.width).toBe(1152);
    expect(frame.height).toBe(820);
    expect(frame.offsetX).toBe(-288);
    expect(frame.offsetY).toBeCloseTo(0);
  });

  it("writes into the object it is given and returns it (nothing is allocated per frame)", () => {
    const out = { width: 0, height: 0, offsetX: 0, offsetY: 0 };
    const frame = viewFrame(1440, 900, { left: 288, top: 0, right: 0, bottom: 80 }, 0.3, out);

    expect(frame).toBe(out);
    expect(out).toMatchObject({ width: 1152, height: 820, offsetX: -288 });
  });

  it("never collapses under absurd insets", () => {
    const frame = viewFrame(400, 800, { left: 390, top: 0, right: 390, bottom: 900 }, 0.3);

    expect(frame.width).toBeCloseTo(120);
    expect(frame.height).toBeCloseTo(240);
    expect(-frame.offsetX + frame.width).toBeLessThanOrEqual(400);
    expect(-frame.offsetY + frame.height).toBeLessThanOrEqual(800);
  });
});

describe("writeScreenFocusPose", () => {
  const centre = { x: -2.2, y: 1.95, z: -3.8 };
  const normal = { x: 0, z: 1 };
  const size = { width: 2.8, height: 1.575 };
  const focus = { widthShare: 0.6, heightShare: 0.6, elevationDeg: 13 };

  it("looks at the middle of the picture from in front of it and a little above", () => {
    const pose = writeScreenFocusPose(centre, normal, size, 16 / 9, FOV, focus, newPose());

    expect(pose.lookAt).toEqual(centre);
    expect(pose.position.x).toBeCloseTo(centre.x);
    expect(pose.position.z).toBeGreaterThan(centre.z);
    expect(pose.position.y).toBeGreaterThan(centre.y);
  });

  it.each([16 / 9, 1, 390 / 700])("shows the whole picture at aspect %s", (aspect) => {
    const pose = writeScreenFocusPose(centre, normal, size, aspect, FOV, focus, newPose());
    const camera = { position: pose.position, target: pose.lookAt, fovDeg: FOV };

    for (const side of [-1, 1]) {
      for (const up of [-1, 1]) {
        const corner = {
          x: centre.x + (side * size.width) / 2,
          y: centre.y + (up * size.height) / 2,
          z: centre.z,
        };
        const screen = projectToScreen(camera, aspect, corner);
        expect(screen).not.toBeNull();
        expect(screen?.x).toBeGreaterThan(0.1);
        expect(screen?.x).toBeLessThan(0.9);
        expect(screen?.y).toBeGreaterThan(0.1);
        expect(screen?.y).toBeLessThan(0.9);
      }
    }
  });

  it("stands farther back on a narrow screen", () => {
    const wide = writeScreenFocusPose(centre, normal, size, 16 / 9, FOV, focus, newPose());
    const narrow = writeScreenFocusPose(centre, normal, size, 390 / 700, FOV, focus, newPose());

    expect(orbit(narrow)).toBeGreaterThan(orbit(wide));
  });
});

describe("mixPose", () => {
  const goal = { position: { x: 10, y: 20, z: 30 }, lookAt: { x: 1, y: 2, z: 3 } };

  it("leaves the pose at 0, puts it on the goal at 1 and goes halfway at a half", () => {
    expect(mixPose(newPose(), goal, 0)).toEqual(newPose());
    expect(mixPose(newPose(), goal, 1)).toEqual(goal);
    expect(mixPose(newPose(), goal, 0.5)).toEqual({
      position: { x: 5, y: 10, z: 15 },
      lookAt: { x: 0.5, y: 1, z: 1.5 },
    });
  });

  it("clamps the share", () => {
    expect(mixPose(newPose(), goal, 7)).toEqual(goal);
    expect(mixPose(newPose(), goal, -1)).toEqual(newPose());
  });
});

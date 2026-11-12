import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS, ROOM_FPS, roomWalkArea, type WalkableRoom } from "@/config/interiorRooms";

import { readingDistance, readingPose } from "./readingPose";

const room = INTERIOR_ROOMS.cv as WalkableRoom;
const screen = room.screen;
if (screen === null) throw new Error("the CV room has a projection");
const area = roomWalkArea();
const shares = ROOM_FPS.reading;
const FOV = ROOM_FPS.fovDeg;
/** The back wall's plane (the picture's z, give or take its centimetre off the wall). */
const WALL_Z = -4;

describe("readingDistance", () => {
  it("stands farther back on a narrower view, and for a larger picture", () => {
    const wide = readingDistance(screen, 1.6, FOV, shares);
    const narrow = readingDistance(screen, 0.8, FOV, shares);

    expect(narrow).toBeGreaterThan(wide);
    expect(readingDistance({ width: 8, height: 4 }, 1.6, FOV, shares)).toBeGreaterThan(wide);
  });

  it("fits the picture into the shares it is given", () => {
    const aspect = 1.6;
    const distance = readingDistance(screen, aspect, FOV, shares);
    const halfTan = Math.tan((FOV * Math.PI) / 360);
    const widthShare = screen.width / (2 * distance * halfTan * aspect);
    const heightShare = screen.height / (2 * distance * halfTan);

    expect(widthShare).toBeLessThanOrEqual(shares.widthShare + 1e-9);
    expect(heightShare).toBeLessThanOrEqual(shares.heightShare + 1e-9);
    expect(Math.max(widthShare / shares.widthShare, heightShare / shares.heightShare)).toBeCloseTo(
      1,
    );
  });
});

describe("readingPose", () => {
  it("stands straight in front of the picture, facing it", () => {
    const pose = readingPose(screen, 1.6, FOV, shares, area);

    expect(pose.x).toBeCloseTo(screen.at);
    expect(pose.yawDeg).toBeCloseTo(180);
  });

  it("is never nearer than the room's own reading spot", () => {
    const pose = readingPose(screen, 4, FOV, shares, area);
    expect(pose.z).toBeGreaterThanOrEqual(screen.approach.z - 1e-9);
  });

  it("stands farther back on a phone held upright, within the floor", () => {
    const desktop = readingPose(screen, 1.3, FOV, shares, area);
    const phone = readingPose(screen, 0.8, FOV, shares, area);

    expect(phone.z - WALL_Z).toBeGreaterThan(desktop.z - WALL_Z);
    expect(phone.z).toBeLessThanOrEqual(area.maxZ);
    const absurd = readingPose(screen, 0.05, FOV, shares, area);
    expect(absurd.z).toBe(area.maxZ);
  });
});

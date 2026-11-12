import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";
import type { Vec3 } from "@/lib/geometry";

import { hitsScreen, pickRoom, screenHit } from "./roomPick";

const room = INTERIOR_ROOMS.cv as WalkableRoom;
const EYE: Vec3 = { x: 0, y: 6, z: 9 };
const FAR = 100;

function towards(target: Vec3): Vec3 {
  const d = { x: target.x - EYE.x, y: target.y - EYE.y, z: target.z - EYE.z };
  const length = Math.hypot(d.x, d.y, d.z);
  return { x: d.x / length, y: d.y / length, z: d.z / length };
}

describe("pickRoom", () => {
  const screen = room.screen;
  if (screen === null) throw new Error("the CV room has a screen");
  const backWallZ = -ROOM_SHELL.depth / 2;

  it("answers with the floor point the ray looks at", () => {
    const pick = pickRoom(EYE, towards({ x: 1, y: 0, z: 2 }), room, FAR);

    expect(pick?.kind).toBe("ground");
    if (pick?.kind === "ground") {
      expect(pick.point.x).toBeCloseTo(1);
      expect(pick.point.z).toBeCloseTo(2);
    }
  });

  it("answers with the screen when the ray meets it on the wall", () => {
    const centre = { x: screen.at, y: screen.y, z: backWallZ };

    const pick = pickRoom(EYE, towards(centre), room, FAR);
    expect(pick?.kind).toBe("screen");
    if (pick?.kind === "screen") {
      expect(pick.u).toBeCloseTo(0.5);
      expect(pick.v).toBeCloseTo(0.5);
    }
    expect(hitsScreen(EYE, towards(centre), screen)).toBe(true);
  });

  it("tells where on the screen the ray lands: u from its left, v from its top", () => {
    const upperLeft = {
      x: screen.at - screen.width / 4,
      y: screen.y + screen.height / 4,
      z: backWallZ,
    };
    const hit = screenHit(EYE, towards(upperLeft), screen);

    expect(hit?.u).toBeCloseTo(0.25);
    expect(hit?.v).toBeCloseTo(0.25);
  });

  it("misses the screen beside it, above it, and from behind the wall", () => {
    const beside = { x: screen.at + screen.width, y: screen.y, z: backWallZ };
    const above = { x: screen.at, y: screen.y + screen.height, z: backWallZ };

    expect(hitsScreen(EYE, towards(beside), screen)).toBe(false);
    expect(hitsScreen(EYE, towards(above), screen)).toBe(false);
    expect(hitsScreen({ x: screen.at, y: screen.y, z: -9 }, { x: 0, y: 0, z: 1 }, screen)).toBe(
      false,
    );
  });

  it("ignores a ray that looks far outside the room or above the horizon", () => {
    expect(pickRoom(EYE, towards({ x: 20, y: 0, z: 0 }), room, FAR)).toBeNull();
    expect(pickRoom(EYE, { x: 0, y: 0.5, z: -1 }, { ...room, screen: null }, FAR)).toBeNull();
  });

  it("takes a point a little outside the floor (the walk ends at the nearest place)", () => {
    const pick = pickRoom(EYE, towards({ x: ROOM_SHELL.width / 2 + 1, y: 0, z: 0 }), room, FAR);

    expect(pick?.kind).toBe("ground");
  });
});

import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SCREEN } from "@/config/roomScreen";
import { ROOM_SHELL } from "@/config/rooms";

import { radToDeg } from "@/lib/geometry";

import { frontWallU, wallPoint, wallU } from "../builders/roomLayout";
import { walkPreset, walkShell } from "./walkPreset";

const room = INTERIOR_ROOMS.cv as WalkableRoom;

describe("walkShell", () => {
  it("closes the room: a ceiling and a front wall with the room's door", () => {
    const shell = walkShell(room);
    expect(shell.ceiling).toBe(true);
    expect(shell.front?.door).toEqual({
      u: frontWallU(ROOM_SHELL, room.door.x),
      width: room.door.width,
      height: room.door.height,
    });
  });

  it("leaves the plaster bare under the projection, a little wider than the picture", () => {
    const { screen } = room;
    if (screen === null) throw new Error("the CV room has a projection");
    const spans = walkShell(room).plainSpans?.[screen.wall] ?? [];
    const centre = wallU(ROOM_SHELL, screen.wall, screen.at);
    expect(spans).toHaveLength(1);
    expect(spans[0]?.u0).toBeCloseTo(centre - screen.width / 2 - ROOM_SCREEN.plainMarginM);
    expect(spans[0]?.u1).toBeCloseTo(centre + screen.width / 2 + ROOM_SCREEN.plainMarginM);
  });

  it("leaves no bare plaster in a room without a projection", () => {
    expect(walkShell({ ...room, screen: null }).plainSpans).toEqual({});
  });
});

describe("the CV room's spawn", () => {
  it("faces the middle of the projection, so the CV is in view on arrival", () => {
    const { screen, spawn } = room;
    if (screen === null) throw new Error("the CV room has a projection");
    const centre = wallPoint(ROOM_SHELL, screen.wall, wallU(ROOM_SHELL, screen.wall, screen.at), 0);
    const towards = radToDeg(Math.atan2(centre.x - spawn.x, centre.z - spawn.z));
    expect(Math.abs(towards - spawn.yawDeg)).toBeLessThan(1);
  });
});

describe("walkPreset", () => {
  it("hangs the CV room's projector from the ceiling", () => {
    const projector = walkPreset(room).items.find((item) => item.kind === "projector");
    expect(projector).toMatchObject({ mount: "ceiling" });
  });
});

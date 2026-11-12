import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS, type WalkableRoom } from "@/config/interiorRooms";

import { inZone, roomZones, zoneAt } from "./zone";

const room = INTERIOR_ROOMS.cv as WalkableRoom;
const HYSTERESIS = 0.2;

describe("inZone", () => {
  const zone = { minX: 0, maxX: 2, minZ: 0, maxZ: 1 };

  it("includes the edges and grows with the margin", () => {
    expect(inZone(zone, 2, 1)).toBe(true);
    expect(inZone(zone, 2.1, 0.5)).toBe(false);
    expect(inZone(zone, 2.1, 0.5, 0.2)).toBe(true);
    expect(inZone(zone, -0.3, 0.5, 0.2)).toBe(false);
  });
});

describe("zoneAt", () => {
  const exit = room.exit.approach;

  it("is null in the middle of the room", () => {
    expect(zoneAt(room, room.spawn.x, room.spawn.z, null, HYSTERESIS)).toBeNull();
  });

  it("finds the way out, and nothing in front of the projection", () => {
    expect(zoneAt(room, exit.x, exit.z, null, HYSTERESIS)).toBe("exit");
    const screen = room.screen?.approach;
    expect(screen).toBeDefined();
    if (screen) expect(zoneAt(room, screen.x, screen.z, null, HYSTERESIS)).toBeNull();
  });

  it("holds on to the current zone a little beyond its edge", () => {
    const edge = room.exit.zone.minZ - HYSTERESIS / 2;

    expect(zoneAt(room, exit.x, edge, null, HYSTERESIS)).toBeNull();
    expect(zoneAt(room, exit.x, edge, "exit", HYSTERESIS)).toBe("exit");
    expect(zoneAt(room, exit.x, edge - HYSTERESIS, "exit", HYSTERESIS)).toBeNull();
  });

  it("lists the way out as the only zone, with a projection or without", () => {
    expect(roomZones(room).map((entry) => entry.id)).toEqual(["exit"]);
    expect(roomZones({ ...room, screen: null }).map((entry) => entry.id)).toEqual(["exit"]);
  });
});

import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS, ROOM_NAV, roomWalkArea, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_PRESETS, ROOM_SHELL } from "@/config/rooms";
import { HOUSES } from "@/config/routes";

import { isWalkable } from "../navigation/grid";
import { planRoute } from "../navigation/planner";
import { isOutsideArea } from "../navigation/rasterize";
import { buildRoomGrid, getRoomGrid, roomObstacles } from "./roomGrid";
import { walkPreset } from "./walkPreset";

const ROOMS = Object.values(INTERIOR_ROOMS);
/** A model raised less than this stands on the floor (`isStanding`). */
const FLOOR_LEVEL = 0.02;

describe("roomWalkArea", () => {
  const area = roomWalkArea();

  it("keeps the body off the four walls", () => {
    expect(area.minX).toBeGreaterThan(-ROOM_SHELL.width / 2 + ROOM_NAV.agent.radiusM);
    expect(area.maxX).toBeLessThan(ROOM_SHELL.width / 2 - ROOM_NAV.agent.radiusM);
    expect(area.minZ).toBeGreaterThan(-ROOM_SHELL.depth / 2 + ROOM_NAV.agent.radiusM);
    expect(area.maxZ).toBeLessThan(ROOM_SHELL.depth / 2 - ROOM_NAV.agent.radiusM);
  });

  it("is a rectangle to the grid", () => {
    expect(isOutsideArea(area, 0, 0)).toBe(false);
    expect(isOutsideArea(area, area.maxX + 0.01, 0)).toBe(true);
    expect(isOutsideArea(area, area.minX - 0.01, 0)).toBe(true);
    expect(isOutsideArea(area, 0, area.maxZ + 0.01)).toBe(true);
    expect(isOutsideArea(area, 0, area.minZ - 0.01)).toBe(true);
  });
});

describe("roomObstacles", () => {
  it("makes a rectangle of everything that stands on the floor, and of nothing else", () => {
    const obstacles = roomObstacles(ROOM_PRESETS.cv);
    const kinds = obstacles.map((obstacle) => obstacle.id.split(":")[0]);

    expect(kinds).toContain("model");
    expect(kinds).toContain("floorLantern");
    expect(kinds).not.toContain("rug");
    expect(kinds).not.toContain("window");
    expect(kinds).not.toContain("frame");
    // A model on the desk, a ship on a bookshelf and a lamp hung from the ceiling are lifted off
    // the floor: only the furniture that stands on it is in the way.
    const standing = ROOM_PRESETS.cv.items.filter(
      (item) => item.kind === "model" && item.y < FLOOR_LEVEL,
    );
    expect(kinds.filter((kind) => kind === "model")).toHaveLength(standing.length);
    expect(standing.length).toBeLessThan(
      ROOM_PRESETS.cv.items.filter((item) => item.kind === "model").length,
    );
  });
});

describe("walkPreset", () => {
  const base: WalkableRoom = INTERIOR_ROOMS.cv as WalkableRoom;

  it("is the preset itself when the room changes nothing", () => {
    const plain = { ...base, removeItems: [], extraItems: [] };

    expect(walkPreset(plain)).toBe(ROOM_PRESETS[base.presetId]);
  });

  it("leaves out and adds items without touching the preset", () => {
    const before = ROOM_PRESETS.cv.items.length;
    const changed = walkPreset({
      ...base,
      removeItems: [{ kind: "frame", wall: "back", at: -3.3 }],
      extraItems: [{ kind: "globe", place: { x: -3, z: 1, yawDeg: 0 } }],
    });

    expect(changed.items).toHaveLength(before);
    expect(changed.items.some((item) => item.kind === "globe")).toBe(true);
    expect(ROOM_PRESETS.cv.items).toHaveLength(before);
  });
});

describe("every walkable room", () => {
  it("belongs to a house and names an existing preset", () => {
    expect(ROOMS.length).toBeGreaterThan(0);
    for (const room of ROOMS) {
      expect(HOUSES.some((house) => house.id === room.id)).toBe(true);
      expect(ROOM_PRESETS[room.presetId]).toBeDefined();
      expect(INTERIOR_ROOMS[room.id]).toBe(room);
    }
  });

  it.each(ROOMS)("$id: the spawn, the way out and the screen can reach each other", (room) => {
    const grid = buildRoomGrid(room);
    const places = [room.entry, room.spawn, room.exit.approach];
    if (room.screen !== null) places.push(room.screen.approach);

    for (const place of places) expect(isWalkable(grid, place)).toBe(true);
    for (const place of places.slice(1)) {
      const route = planRoute(grid, room.spawn, place);
      expect(route?.exact).toBe(true);
    }
  });

  it.each(ROOMS)("$id: the places to stand lie in their zones", (room) => {
    const inside = (
      zone: { minX: number; maxX: number; minZ: number; maxZ: number },
      point: { x: number; z: number },
    ) => point.x > zone.minX && point.x < zone.maxX && point.z > zone.minZ && point.z < zone.maxZ;

    expect(inside(room.exit.zone, room.exit.approach)).toBe(true);
    expect(inside(room.exit.zone, room.spawn)).toBe(false);
    // The place the projection is read from offers nothing: it is no zone (docs/adr/0014).
    if (room.screen !== null) expect(inside(room.exit.zone, room.screen.approach)).toBe(false);
  });

  it.each(ROOMS)("$id: furniture is not walkable", (room) => {
    const grid = buildRoomGrid(room);

    for (const obstacle of roomObstacles(walkPreset(room))) {
      expect(isWalkable(grid, obstacle.center)).toBe(false);
    }
  });

  it("builds a room's grid once", () => {
    const room = ROOMS[0] as WalkableRoom;

    expect(getRoomGrid(room)).toBe(getRoomGrid(room));
  });
});

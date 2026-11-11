import { ROOM_NAV, roomWalkArea, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SHELL, type RoomPreset } from "@/config/rooms";
import type { RectObstacle } from "@/config/world";

import { footprintOf, isStanding, type RoomSize } from "../builders/roomLayout";
import type { NavGrid } from "../navigation/grid";
import { rasterize } from "../navigation/rasterize";
import { walkPreset } from "./walkPreset";

/**
 * Everything in a room the character has to walk around, as rectangles on the floor: the furniture
 * and props that stand on it (`isStanding`; rugs lie flat and wall hangings are out of the way).
 * Nothing is typed in: move a desk in the preset and the next grid has the new footprint.
 */
export function roomObstacles(preset: RoomPreset, shell: RoomSize = ROOM_SHELL): RectObstacle[] {
  return preset.items.filter(isStanding).map((item, index): RectObstacle => {
    const footprint = footprintOf(shell, item);
    return {
      kind: "rect",
      id: `${item.kind}:${index}`,
      center: { x: footprint.x, y: 0, z: footprint.z },
      yawDeg: footprint.yawDeg,
      width: footprint.width,
      depth: footprint.depth,
    };
  });
}

/** The navigation grid of a walkable room: its floor less the walls, with the furniture cut out. */
export function buildRoomGrid(room: WalkableRoom): NavGrid {
  const area = roomWalkArea();
  return rasterize(area, area, roomObstacles(walkPreset(room)), {
    cellSize: ROOM_NAV.cellSizeM,
    clearance: ROOM_NAV.agent.radiusM + ROOM_NAV.agent.skinM,
  });
}

const grids = new Map<string, NavGrid>();

/** The grid of a room, built once on first use (the furniture does not move). */
export function getRoomGrid(room: WalkableRoom): NavGrid {
  let grid = grids.get(room.id);
  if (grid === undefined) {
    grid = buildRoomGrid(room);
    grids.set(room.id, grid);
  }
  return grid;
}

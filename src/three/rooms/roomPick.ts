import { ROOM_NAV, type ProjectionScreen, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";
import type { Vec3 } from "@/lib/geometry";

import { wallFrame, wallU, type RoomSize } from "../builders/roomLayout";
import { intersectGroundPlane } from "../input/groundPick";
import type { GroundPoint } from "../navigation/shapes";

/** What a click or tap in a room points at. */
export type RoomPick = { kind: "screen" } | { kind: "ground"; point: GroundPoint };

/** A ray this close to parallel with the wall never meets it in a useful place. */
const PARALLEL = 1e-9;
const FLOOR_Y = 0;

/** Does the ray meet the projection screen (a rectangle on a wall, seen from inside the room)? */
export function hitsScreen(
  origin: Vec3,
  direction: Vec3,
  screen: ProjectionScreen,
  shell: RoomSize = ROOM_SHELL,
): boolean {
  const frame = wallFrame(shell, screen.wall);
  const { normal, uDir } = frame;
  const facing = direction.x * normal.x + direction.z * normal.z;
  // The ray must run into the wall, from the room's side.
  if (facing > -PARALLEL) return false;
  const distance =
    ((frame.origin.x - origin.x) * normal.x + (frame.origin.z - origin.z) * normal.z) / facing;
  if (distance <= 0) return false;
  const hit = {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
    z: origin.z + direction.z * distance,
  };
  const u = (hit.x - frame.origin.x) * uDir.x + (hit.z - frame.origin.z) * uDir.z;
  const centre = wallU(shell, screen.wall, screen.at);
  return (
    Math.abs(u - centre) <= screen.width / 2 && Math.abs(hit.y - screen.y) <= screen.height / 2
  );
}

/**
 * What a ray through the camera points at in a room: the projection screen, or a point of the
 * floor (also a little outside it: the walk then ends at the nearest place that can be reached).
 * Null when it points at neither. Plain maths, like the square's picking: no scene raycast.
 */
export function pickRoom(
  origin: Vec3,
  direction: Vec3,
  room: WalkableRoom,
  maxDistance: number,
  shell: RoomSize = ROOM_SHELL,
  margin: number = ROOM_NAV.clickMarginM,
): RoomPick | null {
  if (room.screen !== null && hitsScreen(origin, direction, room.screen, shell)) {
    return { kind: "screen" };
  }
  const point = intersectGroundPlane(origin, direction, FLOOR_Y, maxDistance);
  if (point === null) return null;
  const outside =
    Math.abs(point.x) > shell.width / 2 + margin || Math.abs(point.z) > shell.depth / 2 + margin;
  return outside ? null : { kind: "ground", point };
}

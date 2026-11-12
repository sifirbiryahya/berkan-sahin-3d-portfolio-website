import { ROOM_NAV, type ProjectionScreen, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";
import type { Vec3 } from "@/lib/geometry";

import { wallFrame, wallU, type RoomSize } from "../builders/roomLayout";
import { intersectGroundPlane } from "../input/groundPick";
import type { GroundPoint } from "../navigation/shapes";

/**
 * Where on the projection a ray lands: `u` runs 0 to 1 from its left edge to its right one (seen
 * from inside the room), `v` 0 to 1 from its top to its bottom.
 */
export interface ScreenPoint {
  u: number;
  v: number;
}

/** What a click or tap in a room points at. */
export type RoomPick = ({ kind: "screen" } & ScreenPoint) | { kind: "ground"; point: GroundPoint };

const HALF = 0.5;

/** A ray this close to parallel with the wall never meets it in a useful place. */
const PARALLEL = 1e-9;
const FLOOR_Y = 0;

/**
 * Where the ray meets the projection screen (a rectangle on a wall, seen from inside the room), or
 * null when it does not.
 */
export function screenHit(
  origin: Vec3,
  direction: Vec3,
  screen: ProjectionScreen,
  shell: RoomSize = ROOM_SHELL,
): ScreenPoint | null {
  const frame = wallFrame(shell, screen.wall);
  const { normal, uDir } = frame;
  const facing = direction.x * normal.x + direction.z * normal.z;
  // The ray must run into the wall, from the room's side.
  if (facing > -PARALLEL) return null;
  const distance =
    ((frame.origin.x - origin.x) * normal.x + (frame.origin.z - origin.z) * normal.z) / facing;
  if (distance <= 0) return null;
  const hit = {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
    z: origin.z + direction.z * distance,
  };
  const u = (hit.x - frame.origin.x) * uDir.x + (hit.z - frame.origin.z) * uDir.z;
  const centre = wallU(shell, screen.wall, screen.at);
  const across = (u - centre) / screen.width;
  const down = (screen.y - hit.y) / screen.height;
  if (Math.abs(across) > HALF || Math.abs(down) > HALF) return null;
  return { u: across + HALF, v: down + HALF };
}

/** Does the ray meet the projection screen? */
export function hitsScreen(
  origin: Vec3,
  direction: Vec3,
  screen: ProjectionScreen,
  shell: RoomSize = ROOM_SHELL,
): boolean {
  return screenHit(origin, direction, screen, shell) !== null;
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
  const onScreen = room.screen === null ? null : screenHit(origin, direction, room.screen, shell);
  if (onScreen !== null) return { kind: "screen", ...onScreen };
  const point = intersectGroundPlane(origin, direction, FLOOR_Y, maxDistance);
  if (point === null) return null;
  const outside =
    Math.abs(point.x) > shell.width / 2 + margin || Math.abs(point.z) > shell.depth / 2 + margin;
  return outside ? null : { kind: "ground", point };
}

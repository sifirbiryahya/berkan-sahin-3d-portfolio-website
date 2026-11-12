import type { RoomItemRef, WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SCREEN } from "@/config/roomScreen";
import { ROOM_PRESETS, ROOM_SHELL, type RoomItem, type RoomPreset } from "@/config/rooms";

import type { ShellOptions } from "../builders/parts/room/shell";
import { frontWallU, wallU } from "../builders/roomLayout";

function matches(ref: RoomItemRef, item: RoomItem): boolean {
  if (item.kind !== ref.kind) return false;
  const place = item.place;
  if ("wall" in ref) return "wall" in place && place.wall === ref.wall && place.at === ref.at;
  return !("wall" in place) && place.x === ref.x && place.z === ref.z;
}

/**
 * The preset a walkable room is built from: the room's preset without the items the room leaves out
 * and with the ones it adds. The preset itself is not touched, so the offline picture of the room
 * (the backdrop of its page) stays what it was.
 */
export function walkPreset(room: WalkableRoom): RoomPreset {
  const base = ROOM_PRESETS[room.presetId];
  if (room.removeItems.length === 0 && room.extraItems.length === 0) return base;
  const kept = base.items.filter((item) => !room.removeItems.some((ref) => matches(ref, item)));
  return { ...base, items: [...kept, ...room.extraItems] };
}

/**
 * The shell of a walkable room (docs/adr/0014): closed all round, the door in its front wall, and
 * the stretch of wall under the projection left as bare plaster (no panelling, no posts) so the
 * picture falls on a flat surface.
 */
export function walkShell(room: WalkableRoom): ShellOptions {
  const { door, screen } = room;
  const plainSpans: ShellOptions["plainSpans"] = {};
  if (screen !== null) {
    const centre = wallU(ROOM_SHELL, screen.wall, screen.at);
    const half = screen.width / 2 + ROOM_SCREEN.plainMarginM;
    plainSpans[screen.wall] = [{ u0: centre - half, u1: centre + half }];
  }
  return {
    ceiling: true,
    front: { door: { u: frontWallU(ROOM_SHELL, door.x), width: door.width, height: door.height } },
    plainSpans,
  };
}

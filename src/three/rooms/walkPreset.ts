import type { RoomItemRef, WalkableRoom } from "@/config/interiorRooms";
import { ROOM_PRESETS, type RoomItem, type RoomPreset } from "@/config/rooms";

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

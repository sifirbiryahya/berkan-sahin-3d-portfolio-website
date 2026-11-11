import type { RoomZone, RoomZoneId, WalkableRoom } from "@/config/interiorRooms";

/** Is a floor point inside a zone grown by `margin` on every side? */
export function inZone(zone: RoomZone, x: number, z: number, margin = 0): boolean {
  return (
    x >= zone.minX - margin &&
    x <= zone.maxX + margin &&
    z >= zone.minZ - margin &&
    z <= zone.maxZ + margin
  );
}

/** The zones of a room, in the order they are tested. */
export function roomZones(room: WalkableRoom): { id: RoomZoneId; zone: RoomZone }[] {
  const zones: { id: RoomZoneId; zone: RoomZone }[] = [];
  if (room.screen !== null) zones.push({ id: "screen", zone: room.screen.zone });
  zones.push({ id: "exit", zone: room.exit.zone });
  return zones;
}

/**
 * The zone the character stands in. The zone it was in is only left `hysteresis` metres beyond its
 * edge, so standing on an edge does not switch back and forth.
 */
export function zoneAt(
  room: WalkableRoom,
  x: number,
  z: number,
  current: RoomZoneId | null,
  hysteresis: number,
): RoomZoneId | null {
  const zones = roomZones(room);
  const held = zones.find((entry) => entry.id === current);
  if (held !== undefined && inZone(held.zone, x, z, hysteresis)) return held.id;
  return zones.find((entry) => inZone(entry.zone, x, z))?.id ?? null;
}

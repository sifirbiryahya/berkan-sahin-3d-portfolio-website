import type { Group } from "three";

import type { WalkableRoom } from "@/config/interiorRooms";
import { WORLD_BUILD_UNCLAIMED_TTL_MS } from "@/config/scene";

import { createRoom } from "../builders/createRoom";
import { disposeObject3D, type Disposable } from "../geometry/dispose";
import { allMaterials, type MaterialSet } from "../materials/createMaterialSet";
import { walkPreset, walkShell } from "./walkPreset";

/** A built room: its group owns the geometries; the materials belong to the shared set. */
export interface RoomBuild {
  readonly group: Group;
  /**
   * Marks the build as used. The returned release frees the geometries one tick later unless the
   * build is retained again meanwhile (StrictMode re-runs the effects of the same instance).
   */
  retain: () => () => void;
}

interface Entry extends RoomBuild {
  materials: MaterialSet;
  free: () => void;
}

const cache = new Map<string, Entry>();

/** Number of rooms currently built (tests and diagnostics). */
export function cachedRoomBuilds(): number {
  return cache.size;
}

/**
 * The built room of a house, made on first use and shared by everyone who asks for it (the
 * prefetch while the character walks to the door, then the scene that shows it). Like the world
 * build it frees itself: one tick after the last release, or after the unclaimed time-to-live when
 * nobody ever mounted it (the visitor turned back at the door). A room built for another material
 * set (the quality tier changed) is built again; the old one is let go of, not freed on the spot.
 */
export function acquireRoomBuild(
  room: WalkableRoom,
  materials: MaterialSet,
  unclaimedTtlMs: number = WORLD_BUILD_UNCLAIMED_TTL_MS,
): RoomBuild {
  const existing = cache.get(room.id);
  if (existing !== undefined) {
    if (existing.materials === materials) return existing;
    // The old build may be on the screen right now (this runs while rendering): it is not freed
    // here. It leaves the cache and frees itself when its last holder lets go (or after its
    // unclaimed time-to-live), exactly like any other build.
    cache.delete(room.id);
  }

  const group = createRoom(
    { preset: walkPreset(room), walkable: true, shell: walkShell(room) },
    materials,
  );
  let holders = 0;
  let freed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const free = () => {
    if (freed) return;
    freed = true;
    clearTimeout(timer);
    if (cache.get(room.id) === entry) cache.delete(room.id);
    // The shared materials have one owner (the world resources), not the room that draws with them.
    disposeObject3D(group, new Set<Disposable>(allMaterials(materials)));
  };

  const entry: Entry = {
    group,
    materials,
    free,
    retain: () => {
      clearTimeout(timer);
      holders += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holders -= 1;
        if (holders === 0) timer = setTimeout(free, 0);
      };
    },
  };
  timer = setTimeout(free, unclaimedTtlMs);
  cache.set(room.id, entry);
  return entry;
}

/** Frees and forgets every built room (tests, hot reload). */
export function clearRoomBuilds(): void {
  for (const entry of [...cache.values()]) entry.free();
}

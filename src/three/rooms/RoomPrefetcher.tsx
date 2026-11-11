import { useEffect } from "react";

import { roomFor } from "@/config/interiorRooms";
import { useNavigationStore } from "@/store/navigation";

import { whenIdle } from "../core/whenIdle";
import type { MaterialSet } from "../materials/createMaterialSet";
import { acquireRoomBuild } from "./roomBuildCache";
import { getRoomGrid } from "./roomGrid";

/**
 * Builds the room of the house the character has just reached, while the door opens and the warm
 * light covers the screen, so nothing is left to build when the room is shown. A room that is then
 * not entered (the visitor turned back) frees itself (`roomBuildCache`).
 */
export function RoomPrefetcher({ materials }: { materials: MaterialSet }) {
  useEffect(() => {
    let cancel: (() => void) | null = null;
    const stop = useNavigationStore.subscribe((state, previous) => {
      if (state.phase === previous.phase || state.phase !== "approachingDoor") return;
      const room = roomFor(state.targetHouseId);
      if (room === null) return;
      cancel?.();
      cancel = whenIdle(() => {
        acquireRoomBuild(room, materials);
        getRoomGrid(room);
      });
    });
    return () => {
      stop();
      cancel?.();
    };
  }, [materials]);

  return null;
}

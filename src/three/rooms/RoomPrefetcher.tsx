import { useEffect } from "react";

import { roomFor } from "@/config/interiorRooms";
import type { QualityTier } from "@/config/quality";
import { WORLD_BUILD_UNCLAIMED_TTL_MS } from "@/config/scene";
import { useNavigationStore } from "@/store/navigation";

import { whenIdle } from "../core/whenIdle";
import type { MaterialSet } from "../materials/createMaterialSet";
import { discardModelSetIfUnheld } from "../models/modelCache";
import { acquireRoomBuild } from "./roomBuildCache";
import { getRoomGrid } from "./roomGrid";
import { loadRoomModels } from "./roomModels";

/**
 * Loads the furniture of the house the character has just reached and builds its room, while the
 * door opens and the warm light covers the screen, so nothing is left to load or build when the room
 * is shown. A room that is then not entered (the visitor turned back) frees itself
 * (`roomBuildCache`, which holds the loaded furniture).
 */
export function RoomPrefetcher({ materials, tier }: { materials: MaterialSet; tier: QualityTier }) {
  useEffect(() => {
    let cancel: (() => void) | null = null;
    const stop = useNavigationStore.subscribe((state, previous) => {
      if (state.phase === previous.phase || state.phase !== "approachingDoor") return;
      const room = roomFor(state.targetHouseId);
      if (room === null) return;
      cancel?.();
      let cancelled = false;
      cancel = () => {
        cancelled = true;
      };
      void loadRoomModels(room.presetId, tier).then((models) => {
        if (cancelled) {
          discardModelSetIfUnheld(models);
          return;
        }
        const stopIdle = whenIdle(() => {
          acquireRoomBuild(room, materials, WORLD_BUILD_UNCLAIMED_TTL_MS, models);
          getRoomGrid(room);
        });
        // Cancelled before the build: the furniture was loaded for nothing, so it goes back.
        cancel = () => {
          stopIdle();
          discardModelSetIfUnheld(models);
        };
      });
    });
    return () => {
      stop();
      cancel?.();
    };
  }, [materials, tier]);

  return null;
}

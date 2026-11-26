import { useEffect } from "react";

import { roomFor } from "@/config/interiorRooms";
import type { QualityTier } from "@/config/quality";
import { WORLD_BUILD_UNCLAIMED_TTL_MS } from "@/config/scene";
import { useNavigationStore } from "@/store/navigation";

import { whenIdle } from "../core/whenIdle";
import type { MaterialSet } from "../materials/createMaterialSet";
import { holdModelSet, releaseModelSet } from "../models/modelCache";
import { acquireRoomBuild } from "./roomBuildCache";
import { getRoomGrid } from "./roomGrid";
import { loadRoomModels } from "./roomModels";

export interface RoomPrefetcherProps {
  materials: MaterialSet;
  /** The tier the furniture is loaded for: the tier the world was built for, not the live one. */
  modelTier: QualityTier;
}

/**
 * Loads the furniture of the house the character has just reached and builds its room, while the
 * door opens and the warm light covers the screen, so nothing is left to load or build when the room
 * is shown. A room that is then not entered (the visitor turned back) frees itself
 * (`roomBuildCache`, which holds the loaded furniture).
 *
 * Two requests for the same room share one load (`loadModelSet` caches the promise). Every request
 * therefore takes its own hold on the set the moment it arrives, and gives it back one tick after it
 * is cancelled: the request that replaced it takes its hold first, so the set is never freed under a
 * build that is about to use it (and the furniture is not downloaded and uploaded twice).
 */
export function RoomPrefetcher({ materials, modelTier }: RoomPrefetcherProps) {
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
      void loadRoomModels(room.presetId, modelTier).then((models) => {
        holdModelSet(models);
        let released = false;
        // One tick late on purpose: see the comment of the component.
        const release = () => {
          if (released) return;
          released = true;
          setTimeout(() => releaseModelSet(models), 0);
        };
        if (cancelled) {
          release();
          return;
        }
        const stopIdle = whenIdle(() => {
          // The build holds the furniture itself from here on.
          acquireRoomBuild(room, materials, WORLD_BUILD_UNCLAIMED_TTL_MS, models);
          getRoomGrid(room);
          release();
        });
        // Cancelled before the build: the furniture was loaded for nothing, so it goes back.
        cancel = () => {
          stopIdle();
          release();
        };
      });
    });
    return () => {
      stop();
      cancel?.();
    };
  }, [materials, modelTier]);

  return null;
}

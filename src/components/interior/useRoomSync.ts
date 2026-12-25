"use client";

import { useEffect } from "react";

import { currentSceneLife } from "@/components/scene/currentSceneLife";
import { ROOM_TIMING } from "@/config/interiorRooms";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";
import { useSettingsStore } from "@/store/settings";

function closeRoom(): void {
  useRoomStore.getState().dispatch({ type: "ROOM_CLOSED" });
}

/** The door transition is still waiting for the "page" (the room) to paint: tell it not to wait. */
function releaseDoorLight(): void {
  const { sequence, dispatch } = useNavigationStore.getState();
  if (sequence?.kind === "enter" && sequence.stage === "reveal" && sequence.revealAtMs === null) {
    dispatch({ type: "PAGE_PAINTED", seqId: sequence.seqId, atMs: performance.now() });
  }
}

/**
 * Keeps the room machine in step with everything around it while an interior page is mounted
 * (docs/adr/0013). The room gives way to the 2D page, which is always there underneath, when:
 *
 * - the scene cannot run any more (it failed, its context is gone for good, or the visitor switched
 *   simple mode on in the settings);
 * - the room has not been drawn within `ROOM_TIMING.readyTimeoutMs` (the door light is released
 *   too, so the page shows). The clock rests while nothing is drawn: in a hidden tab, and under a
 *   modal.
 *
 * It also tells the room machine when the navigation machine starts the exit by another way than
 * the room's own button ("Meydana Dön" in the menu), so the room stops taking commands.
 */
export function useRoomSync(): void {
  const opening = useRoomStore((state) => state.view === "room" && !state.ready);
  // The clock only runs once the scene itself is up: while it still loads (a room asked for on a
  // page that was opened directly) the scene's own, much longer, load timeout watches over it.
  const sceneUp = useSceneStore((state) => state.status === "ready");
  const paused = useSceneStore((state) => state.paused);
  const waiting = opening && sceneUp && !paused;

  useEffect(() => {
    const check = () => {
      if (useRoomStore.getState().view === "room" && currentSceneLife() === "dead") closeRoom();
    };
    const stopScene = useSceneStore.subscribe(check);
    const stopSettings = useSettingsStore.subscribe(check);
    const stopNavigation = useNavigationStore.subscribe((state, previous) => {
      if (state.phase === "exiting" && previous.phase !== "exiting") {
        useRoomStore.getState().dispatch({ type: "EXIT_STARTED" });
      }
      // The exit did not happen after all (the route never arrived: the navigation machine fell back
      // to "inside"): the room takes commands again instead of staying locked.
      if (previous.phase === "exiting" && state.phase === "inside") {
        useRoomStore.getState().dispatch({ type: "EXIT_ABORTED" });
      }
    });
    return () => {
      stopScene();
      stopSettings();
      stopNavigation();
    };
  }, []);

  useEffect(() => {
    if (!waiting) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const restart = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      timer = setTimeout(() => {
        closeRoom();
        releaseDoorLight();
      }, ROOM_TIMING.readyTimeoutMs);
    };
    restart();
    document.addEventListener("visibilitychange", restart);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [waiting]);
}

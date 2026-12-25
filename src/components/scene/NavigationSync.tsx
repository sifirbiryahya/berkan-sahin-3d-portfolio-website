"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

import { SCENE_ROUTE } from "@/config/scene";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { houseForPath, housePageOf, useNavigationStore } from "@/store/navigation";
import { useRoomStore } from "@/store/room";
import { sceneLife, useSceneStore } from "@/store/scene";

import { currentSceneLife } from "./currentSceneLife";
import { canShowRoom } from "./sceneView";

/**
 * Tells the navigation machine where the visitor is: "inside" a house on an interior page, back on
 * the square after one. Lives in the root layout, so it also covers a first visit straight to an
 * interior page and every move between pages, whoever caused it (a link, the transition's own push,
 * the browser's back and forward buttons). It runs before the browser paints, so a page change the
 * machine did not start (the back button) never shows a frame without the transition's light.
 */
export function NavigationSync() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    const { dispatch } = useNavigationStore.getState();
    // A walkable room belongs to its house's own page: on any other page (another house, or a post
    // opened from the posts room) it is closed (docs/adr/0013, docs/adr/0015).
    const house = houseForPath(pathname);
    const room = useRoomStore.getState();
    if (room.houseId !== null && room.houseId !== housePageOf(pathname)) {
      room.dispatch({ type: "ROOM_CLOSED" });
    }
    dispatch({
      type: "ROUTE_CHANGED",
      pathname,
      // Only a return to the square needs to know whether the scene will ever run; asking costs a
      // test context (about 0.3 s), which an interior page leaves for an idle moment (stage 20).
      scene: pathname === SCENE_ROUTE ? currentSceneLife() : sceneLife(useSceneStore.getState()),
      atMs: performance.now(),
      reduced: prefersReducedMotion(),
    });

    // The door transition waits under its light for the interior to paint for the first time: the
    // second animation frame after it mounted. (The first paint of a full-screen photo can stall for
    // a few hundred milliseconds; the light must not start to lift inside that stall.)
    const { sequence } = useNavigationStore.getState();
    if (sequence?.kind !== "enter" || sequence.stage !== "reveal" || sequence.revealAtMs !== null) {
      return undefined;
    }
    // The visitor came in through the door of a house with a walkable room, and the scene is up:
    // the room is shown instead of the page, and reports its own first frames (RoomReadySignal).
    if (house !== null && canShowRoom(house)) {
      room.dispatch({ type: "ROOM_OPENED", houseId: house });
      return undefined;
    }
    const { seqId } = sequence;
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => {
        dispatch({ type: "PAGE_PAINTED", seqId, atMs: performance.now() });
      });
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [pathname]);

  return null;
}

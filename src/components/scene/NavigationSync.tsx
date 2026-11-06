"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

import { prefersReducedMotion } from "@/lib/reducedMotion";
import { useNavigationStore } from "@/store/navigation";
import { currentSceneLife } from "./currentSceneLife";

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
    dispatch({
      type: "ROUTE_CHANGED",
      pathname,
      scene: currentSceneLife(),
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

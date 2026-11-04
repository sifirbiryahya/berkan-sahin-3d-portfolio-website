"use client";

import { useEffect, type RefObject } from "react";

import { FOCUS_CLEARANCE_PX, INTERIOR_SIDEBAR_QUERY } from "@/config/ui";

/**
 * WCAG 2.4.11 (Focus Not Obscured): below the `lg` breakpoint the menu is a bar fixed to the
 * bottom of the viewport. Browsers do not scroll a focused element that is already inside the
 * viewport, so one sitting under the bar would stay hidden. This scrolls the page just enough to
 * bring it above the bar. `scroll-padding-bottom` (globals.css) covers elements scrolled in from
 * outside the viewport; this covers the rest.
 */
export function useKeepFocusAboveBar(navRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    // Old browsers and jsdom may not have matchMedia: then there is nothing to adjust.
    if (typeof window.matchMedia !== "function") return;
    const sidebar = window.matchMedia(INTERIOR_SIDEBAR_QUERY);

    function onFocusIn(event: FocusEvent) {
      const bar = navRef.current?.closest("header");
      const target = event.target;
      if (sidebar.matches || !bar || !(target instanceof HTMLElement) || bar.contains(target)) {
        return;
      }

      const overlap =
        target.getBoundingClientRect().bottom +
        FOCUS_CLEARANCE_PX -
        bar.getBoundingClientRect().top;
      if (overlap > 0) window.scrollBy({ top: overlap, behavior: "instant" });
    }

    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [navRef]);
}

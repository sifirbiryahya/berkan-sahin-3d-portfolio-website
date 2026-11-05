"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { useNavigationStore } from "@/store/navigation";

/**
 * Tells the navigation machine where the visitor is: "inside" a house on an interior page, back on
 * the square at the door of the house just left. Lives in the root layout, so it also covers a first
 * visit straight to an interior page and every move between pages (docs/adr/0003).
 */
export function NavigationSync() {
  const pathname = usePathname();

  useEffect(() => {
    useNavigationStore.getState().dispatch({ type: "ROUTE_CHANGED", pathname });
  }, [pathname]);

  return null;
}

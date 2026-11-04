import { useSyncExternalStore } from "react";

import { REDUCED_MOTION_QUERY } from "@/config/scene";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const getSnapshot = (): boolean => window.matchMedia(REDUCED_MOTION_QUERY).matches;
/** The scene is client-only, so the server value is never used. */
const getServerSnapshot = (): boolean => false;

/** True when the visitor asked for less motion: waves, boats and the camera then stand still or snap. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

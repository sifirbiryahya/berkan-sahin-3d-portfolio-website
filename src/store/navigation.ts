import { create } from "zustand";

import type { HouseId } from "@/config/routes";

/**
 * Where the visitor is in the 3D square <-> house flow (docs/adr/0003). Stage 4 only defines the
 * vocabulary; the transitions and events are written test-first in stage 6.
 *
 * Per-frame data (character position, speed, path) never lives here: it changes 60 times a second
 * and stays in refs inside src/three.
 */
export const NAVIGATION_PHASES = [
  "idle",
  "moving",
  "approachingDoor",
  "entering",
  "inside",
  "exiting",
] as const;

export type NavigationPhase = (typeof NAVIGATION_PHASES)[number];

export interface NavigationState {
  phase: NavigationPhase;
  /** The house being walked to, entered or left; null while idle. */
  targetHouseId: HouseId | null;
}

export interface NavigationActions {
  /** Skeleton setter; stage 6 replaces it with event-driven transitions. */
  setPhase: (phase: NavigationPhase, targetHouseId?: HouseId | null) => void;
  reset: () => void;
}

export const INITIAL_NAVIGATION_STATE: NavigationState = { phase: "idle", targetHouseId: null };

export const useNavigationStore = create<NavigationState & NavigationActions>()((set) => ({
  ...INITIAL_NAVIGATION_STATE,
  setPhase: (phase, targetHouseId = null) => set({ phase, targetHouseId }),
  reset: () => set(INITIAL_NAVIGATION_STATE),
}));

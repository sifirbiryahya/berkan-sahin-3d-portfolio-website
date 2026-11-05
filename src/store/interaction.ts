import { create } from "zustand";

import type { HouseId } from "@/config/routes";

/**
 * What the visitor points at or focuses (docs/adr/0009). The 3D scene writes the house under the
 * pointer; the labels and the bar write the one they hover or focus; all of them read the result,
 * so a house, its label and its bar entry light up together.
 */
export interface InteractionState {
  hoveredHouseId: HouseId | null;
  focusedHouseId: HouseId | null;
  /** True once the visitor gave a first walk command: the control hint then fades. */
  hintDismissed: boolean;
}

export interface InteractionActions {
  setHovered: (houseId: HouseId | null) => void;
  setFocused: (houseId: HouseId | null) => void;
  dismissHint: () => void;
  reset: () => void;
}

export const INITIAL_INTERACTION_STATE: InteractionState = {
  hoveredHouseId: null,
  focusedHouseId: null,
  hintDismissed: false,
};

export const useInteractionStore = create<InteractionState & InteractionActions>()((set) => ({
  ...INITIAL_INTERACTION_STATE,
  setHovered: (houseId) =>
    set((state) => (state.hoveredHouseId === houseId ? state : { hoveredHouseId: houseId })),
  setFocused: (houseId) =>
    set((state) => (state.focusedHouseId === houseId ? state : { focusedHouseId: houseId })),
  dismissHint: () => set((state) => (state.hintDismissed ? state : { hintDismissed: true })),
  reset: () => set(INITIAL_INTERACTION_STATE),
}));

/** The house to light up: the one under the pointer wins over the one with keyboard focus. */
export function highlightedHouse(state: InteractionState): HouseId | null {
  return state.hoveredHouseId ?? state.focusedHouseId;
}

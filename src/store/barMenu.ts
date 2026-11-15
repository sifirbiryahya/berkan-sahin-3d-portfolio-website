import { create } from "zustand";

/**
 * What the square's bar menus show, for the controls around them (stage 12F): the "Bölgeler" list
 * opens above the bar's right end, where the floating "Aletler" / "Kalk" group sits on a narrow
 * screen, so the group reads whether the list is open to get out of its way.
 */
export interface BarMenuState {
  /** The "Bölgeler" list is open. */
  districtListOpen: boolean;
}

export interface BarMenuActions {
  setDistrictListOpen: (open: boolean) => void;
  reset: () => void;
}

export const INITIAL_BAR_MENU_STATE: BarMenuState = { districtListOpen: false };

export const useBarMenuStore = create<BarMenuState & BarMenuActions>()((set) => ({
  ...INITIAL_BAR_MENU_STATE,
  setDistrictListOpen: (open) =>
    set((state) => (state.districtListOpen === open ? state : { districtListOpen: open })),
  reset: () => set(INITIAL_BAR_MENU_STATE),
}));

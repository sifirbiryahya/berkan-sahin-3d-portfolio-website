import { create } from "zustand";

import type { DistrictId } from "@/config/districts";

/**
 * The bridge between the 3D scene and the "Aletler" menu and "Kalk" button of the bar (stage 12C,
 * docs/adr/0019). The scene (src/three) writes what the character is doing, only when it changes:
 * the district it stands in, which districts it has still to build and the seat or apparatus it uses (with the words to say about it); the
 * page (src/components) writes requests: use a thing from the list, or stand up. A request carries
 * a nonce, so asking for the same thing twice is two requests. Per-frame data never lives here.
 */

/** What the character is using right now, with the words said about it (all from config). */
export interface ActiveUse {
  id: string;
  /** Turkish name of the thing ("Tahterevalli"). */
  label: string;
  /** Set when the name is English ("Bench press"), so it is read as such (WCAG 3.1.2). */
  labelLang?: "en";
  /** Said when it is taken ("Tahterevalliye binildi."). */
  startText: string;
  /** Said when it ends, instead of "Kalkıldı." (the boat: "Tekneden inildi."). */
  endText?: string;
  /** The ride-ending button's words, when they are not "Kalk" (the boat: "İn"). */
  leave?: { text: string; label: string };
  /**
   * True for a ride of the fun fair (12F): the menu stays (the character is still in the district),
   * so when the ride is boarded from it the focus moves to the ride's button ("İn").
   */
  focusLeave?: boolean;
}

/** The last route of an apparatus that ran to its end; `count` tells a new one from the old. */
export interface CompletedUse {
  id: string;
  /** Said when it is over ("Kaydıraktan kayıldı."). */
  doneText: string;
  count: number;
}

/** Something the visitor is told once (why a thing cannot be used now); `count` tells a new one from the old. */
export interface ActivityNotice {
  text: string;
  count: number;
}

export type ActivityRequest =
  { nonce: number; kind: "use"; usableId: string } | { nonce: number; kind: "stand" };

export interface ActivityState {
  /** The district the character stands in (open or not), or null outside any. */
  districtId: DistrictId | null;
  /**
   * The districts the scene is still building (it builds them after the square is on the screen):
   * their things cannot be used yet. A build that gave up leaves none, so nothing stays closed.
   */
  pendingDistricts: readonly DistrictId[];
  active: ActiveUse | null;
  completed: CompletedUse | null;
  notice: ActivityNotice | null;
  /** The last request of the page; the scene carries it out once (it compares the nonce). */
  request: ActivityRequest | null;
  nonce: number;
}

export interface ActivityActions {
  setDistrict: (districtId: DistrictId | null) => void;
  setPendingDistricts: (districts: readonly DistrictId[]) => void;
  /** A district has been built. */
  settleDistrict: (districtId: DistrictId) => void;
  setActive: (active: ActiveUse | null) => void;
  setCompleted: (completed: CompletedUse | null) => void;
  requestUse: (usableId: string) => void;
  requestStand: () => void;
  reset: () => void;
}

export const INITIAL_ACTIVITY_STATE: ActivityState = {
  districtId: null,
  pendingDistricts: [],
  active: null,
  completed: null,
  notice: null,
  request: null,
  nonce: 0,
};

export const useActivityStore = create<ActivityState & ActivityActions>()((set) => ({
  ...INITIAL_ACTIVITY_STATE,
  setDistrict: (districtId) =>
    set((state) => (state.districtId === districtId ? state : { districtId })),
  setPendingDistricts: (pendingDistricts) => set({ pendingDistricts }),
  settleDistrict: (districtId) =>
    set((state) => ({
      pendingDistricts: state.pendingDistricts.filter((id) => id !== districtId),
    })),
  setActive: (active) => set((state) => (state.active?.id === active?.id ? state : { active })),
  setCompleted: (completed) =>
    set((state) =>
      state.completed?.count === completed?.count && state.completed?.id === completed?.id
        ? state
        : { completed },
    ),
  requestUse: (usableId) =>
    set((state) => ({
      nonce: state.nonce + 1,
      request: { nonce: state.nonce + 1, kind: "use", usableId },
    })),
  requestStand: () =>
    set((state) => ({
      nonce: state.nonce + 1,
      request: { nonce: state.nonce + 1, kind: "stand" },
    })),
  reset: () => set(INITIAL_ACTIVITY_STATE),
}));

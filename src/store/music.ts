import { create } from "zustand";

import { MUSIC_MISSING } from "@/config/audio";

/**
 * The background music's state outside the settings (docs/adr/0018): what silences it for a while
 * without changing the visitor's setting (a post's video playing; each holder names itself, the
 * music comes back when the last one lets go), and what the player found out about this device.
 */
export interface MusicState {
  duckedBy: readonly string[];
  /** The music cannot play here (its file is missing): its controls are not offered. */
  unavailable: boolean;
  /** The device sets the volume itself (iOS): the volume slider is not offered. */
  fixedVolume: boolean;
  setStatus: (status: { unavailable: boolean; fixedVolume: boolean }) => void;
  duck: (holder: string) => void;
  unduck: (holder: string) => void;
}

export const useMusicStore = create<MusicState>()((set, get) => ({
  duckedBy: [],
  unavailable: MUSIC_MISSING,
  fixedVolume: false,
  setStatus: ({ unavailable, fixedVolume }) => set({ unavailable, fixedVolume }),
  duck: (holder) => {
    if (get().duckedBy.includes(holder)) return;
    set({ duckedBy: [...get().duckedBy, holder] });
  },
  unduck: (holder) => {
    if (!get().duckedBy.includes(holder)) return;
    set({ duckedBy: get().duckedBy.filter((name) => name !== holder) });
  },
}));

export const musicDucked = (state: MusicState): boolean => state.duckedBy.length > 0;

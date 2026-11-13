import { create } from "zustand";

/**
 * What silences the background music for a while without changing the visitor's setting
 * (docs/adr/0018): a post's video playing, for now. Each holder names itself; the music comes back
 * when the last one lets go.
 */
export interface MusicState {
  duckedBy: readonly string[];
  duck: (holder: string) => void;
  unduck: (holder: string) => void;
}

export const useMusicStore = create<MusicState>()((set, get) => ({
  duckedBy: [],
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

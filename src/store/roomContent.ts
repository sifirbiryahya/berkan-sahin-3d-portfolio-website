import { create } from "zustand";

import type { FeedProjection } from "@/lib/projection";

/**
 * Content the server pages hand to the scene for their room's projection (docs/adr/0015). Most
 * walls are drawn from content modules the scene can import itself (the CV, the About and the
 * Contact pages); the posts are read from disk on the server, so their page passes the feed here
 * and the posts room draws it once it has arrived. Not part of the room machine: it changes with
 * the content, not with what the visitor does.
 */
export interface RoomContentState {
  feed: FeedProjection | null;
  setFeed: (feed: FeedProjection | null) => void;
}

export const useRoomContentStore = create<RoomContentState>()((set, get) => ({
  feed: null,
  setFeed: (feed) => {
    // The same feed again (the page rendered again) keeps the object: nothing is laid out twice.
    if (get().feed === feed || JSON.stringify(get().feed) === JSON.stringify(feed)) return;
    set({ feed });
  },
}));

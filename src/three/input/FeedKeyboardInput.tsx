import { useEffect } from "react";

import { roomAcceptsInput, useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { typesText } from "./keyTargets";

/** Page Down selects the next post of the feed, Page Up the one before (docs/adr/0015). */
const FEED_KEYS: Readonly<Record<string, number>> = { PageDown: 1, PageUp: -1 };

/**
 * The keyboard's way through the feed on the wall of the posts room: Page Up and Page Down step
 * through the posts, like the toolbar's "Önceki yazı" and "Sonraki yazı" (and through the same
 * request of the room machine). The arrows keep walking and turning. Ignored in a text field, with
 * a modifier held, while a dialog rests the scene, and while the room takes no commands.
 */
export function FeedKeyboardInput() {
  useEffect(() => {
    const controller = new AbortController();
    document.addEventListener(
      "keydown",
      (event: KeyboardEvent) => {
        const delta = FEED_KEYS[event.key];
        if (delta === undefined) return;
        if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        if (event.defaultPrevented || typesText(event.target)) return;
        const room = useRoomStore.getState();
        if (useSceneStore.getState().paused || !roomAcceptsInput(room) || room.feed === null)
          return;
        // The page itself does not scroll in the room view; the keys belong to the feed.
        event.preventDefault();
        room.dispatch({ type: "FEED_STEP_REQUESTED", delta });
      },
      { signal: controller.signal },
    );
    return () => controller.abort();
  }, []);

  return null;
}

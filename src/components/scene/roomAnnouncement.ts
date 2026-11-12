import { ROOM_TEXT, type WalkableRoom } from "@/config/interiorRooms";
import type { RoomState } from "@/store/room";

/**
 * What a screen reader hears when something changes in a walkable room, or null when the change
 * says nothing new (the last announcement stays). Driven by the room machine: the visitor came
 * in (and where the wall's text is), stands in front of the way out, is leaving; in the posts room
 * the post the feed has come to (docs/adr/0015); in the contact room the form opening and closing.
 * Walking itself is not announced: every step would talk over the last one.
 */
export function roomAnnouncement(
  state: RoomState,
  previous: RoomState,
  room: Pick<WalkableRoom, "label" | "text">,
): string | null {
  const { announce } = ROOM_TEXT;
  if (state.view !== "room") return previous.view === "room" ? "" : null;
  if (state.leaving) return previous.leaving ? null : announce.leaving;
  if (state.ready && !previous.ready) return `${room.label} ${room.text.entered}`;
  if (state.panelOpen !== previous.panelOpen) {
    return state.panelOpen ? announce.panelOpened : announce.panelClosed;
  }
  if (state.zone !== previous.zone) {
    if (state.zone === "exit") return announce.atExit;
    // Leaving a zone empties the region: coming back to the same place says the same words again,
    // and a live region only reads a change.
    return "";
  }
  // The feed's first layout is part of arriving; a later step or scroll names the post it reached.
  const { feed } = state;
  if (feed !== null && previous.feed !== null && feed.index !== previous.feed.index) {
    return announce.feedItem(feed.index + 1, feed.count, feed.title);
  }
  return null;
}

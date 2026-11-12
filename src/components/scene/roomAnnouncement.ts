import { ROOM_TEXT } from "@/config/interiorRooms";
import type { RoomState } from "@/store/room";

/**
 * What a screen reader hears when something changes in a walkable room, or null when the change
 * says nothing new (the last announcement stays). Driven by the room machine: the visitor came
 * in (and where the CV's text is), stands in front of the way out, is leaving.
 * Walking itself is not announced: every step would talk over the last one.
 *
 * `label` is the room's name ("CV Odası").
 */
export function roomAnnouncement(
  state: RoomState,
  previous: RoomState,
  label: string,
): string | null {
  const { announce } = ROOM_TEXT;
  if (state.view !== "room") return previous.view === "room" ? "" : null;
  if (state.leaving) return previous.leaving ? null : announce.leaving;
  if (state.ready && !previous.ready) return `${label} ${announce.entered}`;
  if (state.zone !== previous.zone) {
    if (state.zone === "exit") return announce.atExit;
    // Leaving a zone empties the region: coming back to the same place says the same words again,
    // and a live region only reads a change.
    return "";
  }
  return null;
}

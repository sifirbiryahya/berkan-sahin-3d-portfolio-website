import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS, ROOM_TEXT, type WalkableRoom } from "@/config/interiorRooms";
import { INITIAL_ROOM_STATE, transitionRoom, type RoomEvent, type RoomState } from "@/store/room";

import { roomAnnouncement } from "./roomAnnouncement";

const ROOM = INTERIOR_ROOMS.cv as WalkableRoom;
const { announce } = ROOM_TEXT;

/** The announcement for one event applied to a state. */
function after(state: RoomState, event: RoomEvent): [RoomState, string | null] {
  const next = transitionRoom(state, event);
  return [next, roomAnnouncement(next, state, ROOM)];
}

const opened = transitionRoom(INITIAL_ROOM_STATE, { type: "ROOM_OPENED", houseId: "cv" });
const ready = transitionRoom(opened, { type: "ROOM_READY" });
const atExit = transitionRoom(ready, { type: "ZONE_CHANGED", zone: "exit" });

describe("roomAnnouncement", () => {
  it("says nothing while the room is still behind the door light", () => {
    expect(roomAnnouncement(opened, INITIAL_ROOM_STATE, ROOM)).toBeNull();
  });

  it("names the room once it is on the screen", () => {
    const [, text] = after(opened, { type: "ROOM_READY" });

    expect(text).toBe(`${ROOM.label} ${ROOM.text.entered}`);
    // A screen reader cannot read the picture on the wall: it is told where the text is.
    expect(text).toContain(ROOM_TEXT.pageView);
  });

  it("says where the character stands when it stops in a zone, and empties the region when it leaves", () => {
    expect(after(ready, { type: "ZONE_CHANGED", zone: "exit" })[1]).toBe(announce.atExit);
    expect(after(atExit, { type: "ZONE_CHANGED", zone: null })[1]).toBe("");
  });

  it("says it again when the character comes back to the same place", () => {
    const [away, cleared] = after(atExit, { type: "ZONE_CHANGED", zone: null });
    const [, again] = after(away, { type: "ZONE_CHANGED", zone: "exit" });

    expect(cleared).toBe("");
    expect(again).toBe(announce.atExit);
  });

  it("does not talk over itself while the character walks", () => {
    expect(after(ready, { type: "WALK_STARTED" })[1]).toBeNull();
    expect(after(ready, { type: "WALK_REQUESTED", target: "exit" })[1]).toBeNull();
  });

  it("announces leaving once", () => {
    const [leaving, text] = after(ready, { type: "EXIT_STARTED" });

    expect(text).toBe(announce.leaving);
    expect(roomAnnouncement(leaving, leaving, ROOM)).toBeNull();
  });

  it("falls silent when the room closes, and stays out of the page view", () => {
    const [closed, text] = after(atExit, { type: "ROOM_CLOSED" });

    expect(text).toBe("");
    expect(roomAnnouncement(closed, closed, ROOM)).toBeNull();
  });

  it("names the post the feed reached, but not the feed's first layout", () => {
    const feed = { index: 0, count: 3, slug: "a", title: "İlk" };
    const [laidOut, first] = after(ready, { type: "FEED_CHANGED", feed });
    const [, second] = after(laidOut, {
      type: "FEED_CHANGED",
      feed: { ...feed, index: 1, slug: "b", title: "İkinci" },
    });

    expect(first).toBeNull();
    expect(second).toBe(announce.feedItem(2, 3, "İkinci"));
  });

  it("says when the dialog opens and closes", () => {
    const [open, opened] = after(ready, { type: "PANEL_OPENED" });

    expect(opened).toBe(announce.panelOpened);
    expect(after(open, { type: "PANEL_CLOSED" })[1]).toBe(announce.panelClosed);
  });
});

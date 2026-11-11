import { describe, expect, it } from "vitest";

import { ROOM_TEXT } from "@/config/interiorRooms";
import { INITIAL_ROOM_STATE, transitionRoom, type RoomEvent, type RoomState } from "@/store/room";

import { roomAnnouncement } from "./roomAnnouncement";

const LABEL = "CV Odası";
const { announce } = ROOM_TEXT;

/** The announcement for one event applied to a state. */
function after(state: RoomState, event: RoomEvent): [RoomState, string | null] {
  const next = transitionRoom(state, event);
  return [next, roomAnnouncement(next, state, LABEL)];
}

const opened = transitionRoom(INITIAL_ROOM_STATE, { type: "ROOM_OPENED", houseId: "cv" });
const ready = transitionRoom(opened, { type: "ROOM_READY" });
const atScreen = transitionRoom(ready, { type: "ZONE_CHANGED", zone: "screen" });

describe("roomAnnouncement", () => {
  it("says nothing while the room is still behind the door light", () => {
    expect(roomAnnouncement(opened, INITIAL_ROOM_STATE, LABEL)).toBeNull();
  });

  it("names the room once it is on the screen", () => {
    const [, text] = after(opened, { type: "ROOM_READY" });

    expect(text).toBe(`${LABEL} ${announce.entered}`);
  });

  it("says where the character stands when it stops in a zone, and empties the region when it leaves", () => {
    expect(after(ready, { type: "ZONE_CHANGED", zone: "screen" })[1]).toBe(announce.atScreen);
    expect(after(ready, { type: "ZONE_CHANGED", zone: "exit" })[1]).toBe(announce.atExit);
    expect(after(atScreen, { type: "ZONE_CHANGED", zone: null })[1]).toBe("");
  });

  it("says it again when the character comes back to the same place", () => {
    const [away, cleared] = after(atScreen, { type: "ZONE_CHANGED", zone: null });
    const [, again] = after(away, { type: "ZONE_CHANGED", zone: "screen" });

    expect(cleared).toBe("");
    expect(again).toBe(announce.atScreen);
  });

  it("does not talk over itself while the character walks", () => {
    expect(after(ready, { type: "WALK_STARTED" })[1]).toBeNull();
    expect(after(ready, { type: "WALK_REQUESTED", target: "exit" })[1]).toBeNull();
  });

  it("announces the panel opening and closing", () => {
    const [open, opening] = after(atScreen, { type: "PANEL_OPENED" });

    expect(opening).toBe(announce.panelOpened);
    expect(after(open, { type: "PANEL_CLOSED" })[1]).toBe(announce.panelClosed);
  });

  it("announces leaving once", () => {
    const [leaving, text] = after(ready, { type: "EXIT_STARTED" });

    expect(text).toBe(announce.leaving);
    expect(roomAnnouncement(leaving, leaving, LABEL)).toBeNull();
  });

  it("falls silent when the room closes, and stays out of the page view", () => {
    const [closed, text] = after(atScreen, { type: "ROOM_CLOSED" });

    expect(text).toBe("");
    expect(roomAnnouncement(closed, closed, LABEL)).toBeNull();
  });
});

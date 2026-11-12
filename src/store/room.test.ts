import { beforeEach, describe, expect, it } from "vitest";

import {
  INITIAL_ROOM_STATE,
  NO_ROOM_INSETS,
  roomMode,
  transitionRoom,
  useRoomStore,
  type RoomEvent,
  type RoomState,
} from "./room";

function run(events: readonly RoomEvent[], from: RoomState = INITIAL_ROOM_STATE): RoomState {
  return events.reduce(transitionRoom, from);
}

const OPEN: RoomEvent = { type: "ROOM_OPENED", houseId: "cv" };
const READY: RoomEvent = { type: "ROOM_READY" };
const exploring = run([OPEN, READY]);
const atExit = run([{ type: "ZONE_CHANGED", zone: "exit" }], exploring);

describe("transitionRoom", () => {
  it("starts as the page", () => {
    expect(INITIAL_ROOM_STATE.view).toBe("page");
    expect(roomMode(INITIAL_ROOM_STATE)).toBeNull();
  });

  it("opens a room, which is loading until it has rendered", () => {
    const opened = run([OPEN]);

    expect(opened).toMatchObject({ view: "room", houseId: "cv", ready: false });
    expect(roomMode(opened)).toBe("loading");
    expect(roomMode(exploring)).toBe("exploring");
    expect(transitionRoom(exploring, READY)).toBe(exploring);
  });

  it("refuses to open the room that is open, and opens another one fresh", () => {
    expect(transitionRoom(atExit, OPEN)).toBe(atExit);
    const other = transitionRoom(atExit, { type: "ROOM_OPENED", houseId: "about" });

    expect(other).toMatchObject({ houseId: "about", ready: false, zone: null });
  });

  it("closes back to the page and forgets what went on", () => {
    const closed = run([{ type: "ROOM_CLOSED" }], atExit);

    expect(closed).toMatchObject({ view: "page", houseId: null, ready: false, zone: null });
    expect(transitionRoom(closed, { type: "ROOM_CLOSED" })).toBe(closed);
  });

  it("refuses room events in the page view", () => {
    const page = INITIAL_ROOM_STATE;
    const events: RoomEvent[] = [
      READY,
      { type: "WALK_REQUESTED", target: "screen" },
      { type: "WALK_STARTED" },
      { type: "WALK_ENDED" },
      { type: "ZONE_CHANGED", zone: "exit" },
      { type: "EXIT_STARTED" },
      { type: "EXIT_ABORTED" },
    ];

    for (const event of events) expect(transitionRoom(page, event)).toBe(page);
  });

  it("reports walking and the zone the character stands in", () => {
    const walking = run([{ type: "WALK_STARTED" }], exploring);

    expect(roomMode(walking)).toBe("walking");
    expect(transitionRoom(walking, { type: "WALK_STARTED" })).toBe(walking);
    expect(roomMode(run([{ type: "WALK_ENDED" }], walking))).toBe("exploring");
    expect(roomMode(atExit)).toBe("atZone");
    expect(transitionRoom(atExit, { type: "ZONE_CHANGED", zone: "exit" })).toBe(atExit);
    expect(roomMode(run([{ type: "ZONE_CHANGED", zone: null }], atExit))).toBe("exploring");
  });

  it("files walk requests with ids that never repeat, even across rooms", () => {
    const first = run([{ type: "WALK_REQUESTED", target: "screen" }], exploring);
    const second = run([{ type: "WALK_REQUESTED", target: "exit" }], first);
    const reopened = run([{ type: "ROOM_CLOSED" }, OPEN, READY], second);
    const third = run([{ type: "WALK_REQUESTED", target: "screen" }], reopened);

    expect(first.request).toEqual({ id: 1, target: "screen" });
    expect(run([{ type: "WALK_REQUESTED", target: "spawn" }], atExit).request?.target).toBe(
      "spawn",
    );
    expect(second.request).toEqual({ id: 2, target: "exit" });
    expect(reopened.request).toBeNull();
    expect(third.request?.id).toBe(3);
  });

  it("does not take a walk request before the room is ready", () => {
    const loading = run([OPEN]);

    expect(transitionRoom(loading, { type: "WALK_REQUESTED", target: "exit" })).toBe(loading);
  });

  it("leaves once, drops the pending walk and can be called off", () => {
    const requested = run([{ type: "WALK_REQUESTED", target: "screen" }], exploring);
    const leaving = transitionRoom(requested, { type: "EXIT_STARTED" });

    expect(roomMode(leaving)).toBe("leaving");
    expect(leaving.request).toBeNull();
    expect(transitionRoom(leaving, { type: "EXIT_STARTED" })).toBe(leaving);
    expect(transitionRoom(leaving, { type: "WALK_REQUESTED", target: "exit" })).toBe(leaving);
    expect(roomMode(transitionRoom(leaving, { type: "EXIT_ABORTED" }))).toBe("exploring");
    expect(transitionRoom(exploring, { type: "EXIT_ABORTED" })).toBe(exploring);
  });
});

describe("useRoomStore", () => {
  beforeEach(() => useRoomStore.getState().reset());

  it("applies events and does not notify for a refused one", () => {
    let calls = 0;
    const stop = useRoomStore.subscribe(() => {
      calls += 1;
    });
    useRoomStore.getState().dispatch(OPEN);
    useRoomStore.getState().dispatch(OPEN);
    stop();

    expect(useRoomStore.getState().view).toBe("room");
    expect(calls).toBe(1);
  });

  it("keeps the insets apart from the machine and ignores an unchanged measurement", () => {
    const insets = { left: 288, top: 0, right: 0, bottom: 0 };
    useRoomStore.getState().setInsets(insets);
    const held = useRoomStore.getState().insets;
    useRoomStore.getState().setInsets({ ...insets });
    useRoomStore.getState().dispatch(OPEN);

    expect(useRoomStore.getState().insets).toBe(held);
    useRoomStore.getState().reset();
    expect(useRoomStore.getState().insets).toEqual(NO_ROOM_INSETS);
    expect(useRoomStore.getState().view).toBe("page");
  });
});

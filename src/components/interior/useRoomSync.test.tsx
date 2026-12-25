import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ROOM_TIMING } from "@/config/interiorRooms";
import { useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { useRoomSync } from "./useRoomSync";

const view = () => useRoomStore.getState().view;
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

function showTab(state: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(() => {
  vi.useFakeTimers();
  useSceneStore.setState({ status: "ready", paused: false });
  useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "cv" });
});
afterEach(() => {
  act(() => {
    useRoomStore.getState().dispatch({ type: "ROOM_CLOSED" });
    useSceneStore.getState().reset();
  });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a room that is not drawn in time", () => {
  it("gives way to the page", () => {
    renderHook(() => useRoomSync());
    wait(ROOM_TIMING.readyTimeoutMs - 1);
    expect(view()).toBe("room");
    wait(1);
    expect(view()).toBe("page");
  });

  it("stays once it has been drawn", () => {
    renderHook(() => useRoomSync());
    act(() => useRoomStore.getState().dispatch({ type: "ROOM_READY" }));
    wait(ROOM_TIMING.readyTimeoutMs * 2);
    expect(view()).toBe("room");
  });

  it("is not blamed for the time in a hidden tab, where nothing is drawn", () => {
    renderHook(() => useRoomSync());
    showTab("hidden");
    wait(ROOM_TIMING.readyTimeoutMs * 2);
    expect(view()).toBe("room");
    showTab("visible");
    wait(ROOM_TIMING.readyTimeoutMs);
    expect(view()).toBe("page");
  });

  it("is not blamed for the time under a modal, which rests the drawing", () => {
    renderHook(() => useRoomSync());
    act(() => useSceneStore.setState({ paused: true }));
    wait(ROOM_TIMING.readyTimeoutMs * 2);
    expect(view()).toBe("room");
  });
});

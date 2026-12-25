import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ROOM_TEXT } from "@/config/interiorRooms";
import { WEBGL_PROBE } from "@/config/ui";
import { currentSceneLife } from "@/components/scene/currentSceneLife";
import { resetWebgl2Cache } from "@/lib/webgl";
import { useSceneStore } from "@/store/scene";

import { WalkRoomButton } from "./WalkRoomButton";

const getContext = vi.fn(() => ({ getExtension: () => null }));
const button = () => screen.queryByRole("button", { name: ROOM_TEXT.walkRoom });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(getContext as never);
  resetWebgl2Cache();
  useSceneStore.getState().reset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  getContext.mockClear();
  resetWebgl2Cache();
});

describe("WalkRoomButton", () => {
  it("does not try WebGL while the page is starting, and appears once it has", () => {
    render(<WalkRoomButton house="cv" />);

    expect(getContext).not.toHaveBeenCalled();
    expect(button()).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(WEBGL_PROBE.fallbackMs));

    expect(getContext).toHaveBeenCalledTimes(1);
    expect(button()).toBeInTheDocument();
  });

  it("shows at once on the next page, the answer being known", () => {
    const first = render(<WalkRoomButton house="cv" />);
    act(() => vi.advanceTimersByTime(WEBGL_PROBE.fallbackMs));
    first.unmount();

    render(<WalkRoomButton house="about" />);

    expect(button()).toBeInTheDocument();
  });

  it("does not try it at all after the page was left", () => {
    render(<WalkRoomButton house="cv" />).unmount();

    act(() => vi.advanceTimersByTime(WEBGL_PROBE.fallbackMs));

    expect(getContext).not.toHaveBeenCalled();
  });

  it("decides on demand for a click that comes before the idle moment", () => {
    render(<WalkRoomButton house="cv" />);

    expect(currentSceneLife()).not.toBe("dead");
    expect(getContext).toHaveBeenCalledTimes(1);
  });
});

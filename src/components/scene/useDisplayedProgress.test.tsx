import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDisplayedProgress } from "./useDisplayedProgress";

const FRAME_MS = 16;

/** Runs this many animation frames of the fake clock. */
function runFrames(count: number) {
  act(() => {
    vi.advanceTimersByTime(FRAME_MS * count);
  });
}

describe("useDisplayedProgress", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts at zero and climbs towards the target without passing it", () => {
    const { result } = renderHook(() => useDisplayedProgress(60, false));
    expect(result.current).toBe(0);

    let previous = 0;
    for (let i = 0; i < 20; i += 1) {
      runFrames(1);
      expect(result.current).toBeGreaterThanOrEqual(previous);
      expect(result.current).toBeLessThanOrEqual(60);
      previous = result.current;
    }
    expect(previous).toBeGreaterThan(0);
  });

  it("lands on the target and stops asking for frames", () => {
    const { result } = renderHook(() => useDisplayedProgress(40, false));
    runFrames(600);
    expect(result.current).toBe(40);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("follows a lower target at once", () => {
    const { result, rerender } = renderHook(({ target }) => useDisplayedProgress(target, false), {
      initialProps: { target: 80 },
    });
    runFrames(600);
    expect(result.current).toBe(80);

    rerender({ target: 5 });
    runFrames(2);
    expect(result.current).toBe(5);
  });

  it("is the real value under reduced motion, with no frame loop", () => {
    const { result, rerender } = renderHook(({ target }) => useDisplayedProgress(target, true), {
      initialProps: { target: 33 },
    });
    expect(result.current).toBe(33);
    expect(vi.getTimerCount()).toBe(0);

    rerender({ target: 71 });
    expect(result.current).toBe(71);
  });

  it("does not loop on a target that is not a number", () => {
    renderHook(() => useDisplayedProgress(Number.NaN, false));
    runFrames(5);
    expect(vi.getTimerCount()).toBe(0);
  });
});

import { describe, expect, it } from "vitest";

import { createCrossfadeState, stepCrossfade } from "./crossfade";

const FRAME_S = 1 / 60;

describe("stepCrossfade", () => {
  it("starts on idle", () => {
    expect(createCrossfadeState().walkWeight).toBe(0);
  });

  it("moves linearly towards walk and takes the whole duration, no more", () => {
    const state = createCrossfadeState();
    expect(stepCrossfade(state, "walk", 0.1, 0.4)).toBeCloseTo(0.25);
    expect(stepCrossfade(state, "walk", 0.1, 0.4)).toBeCloseTo(0.5);
    stepCrossfade(state, "walk", 0.1, 0.4);
    expect(stepCrossfade(state, "walk", 0.1, 0.4)).toBe(1);
    expect(stepCrossfade(state, "walk", 0.1, 0.4)).toBe(1);
  });

  it("fades back to idle at the same rate and never goes below 0", () => {
    const state = createCrossfadeState();
    stepCrossfade(state, "walk", 1, 0.4);
    expect(stepCrossfade(state, "idle", 0.2, 0.4)).toBeCloseTo(0.5);
    expect(stepCrossfade(state, "idle", 5, 0.4)).toBe(0);
  });

  it("can turn round half way: it reverses from where it is", () => {
    const state = createCrossfadeState();
    stepCrossfade(state, "walk", 0.2, 0.4);
    expect(stepCrossfade(state, "idle", 0.1, 0.4)).toBeCloseTo(0.25);
  });

  it("is frame-rate independent", () => {
    const slow = createCrossfadeState();
    for (let i = 0; i < 6; i += 1) stepCrossfade(slow, "walk", 1 / 30, 0.4);
    const fast = createCrossfadeState();
    for (let i = 0; i < 24; i += 1) stepCrossfade(fast, "walk", 1 / 120, 0.4);
    expect(slow.walkWeight).toBeCloseTo(fast.walkWeight, 6);
  });

  it("jumps with a zero duration (reduced motion)", () => {
    const state = createCrossfadeState();
    expect(stepCrossfade(state, "walk", FRAME_S, 0)).toBe(1);
    expect(stepCrossfade(state, "idle", FRAME_S, 0)).toBe(0);
  });

  it("ignores a negative time step", () => {
    const state = createCrossfadeState();
    expect(stepCrossfade(state, "walk", -1, 0.4)).toBe(0);
  });
});

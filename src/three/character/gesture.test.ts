import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";

import {
  createGestureState,
  doorPushedShut,
  gestureProgress,
  resetGesture,
  startGesture,
} from "./gesture";

const T0 = 5000;
const DURATION_MS = 700;
const { pushAt } = CHARACTER.pose.gestures.closeDoor;

describe("gestureProgress", () => {
  it("is 0 with no gesture", () => {
    expect(gestureProgress(createGestureState(), T0)).toBe(0);
  });

  it("runs from 0 to 1 over its duration and stays at 1 afterwards", () => {
    const state = createGestureState();
    startGesture(state, "closeDoor", T0, DURATION_MS);
    expect(gestureProgress(state, T0 - 50)).toBe(0);
    expect(gestureProgress(state, T0)).toBe(0);
    expect(gestureProgress(state, T0 + DURATION_MS / 2)).toBeCloseTo(0.5);
    expect(gestureProgress(state, T0 + DURATION_MS)).toBe(1);
    expect(gestureProgress(state, T0 + DURATION_MS * 50)).toBe(1);
  });

  it("is over at once for a zero duration", () => {
    const state = createGestureState();
    startGesture(state, "closeDoor", T0, 0);
    expect(gestureProgress(state, T0)).toBe(1);
    expect(gestureProgress(state, T0 - 1)).toBe(0);
  });

  it("is 0 again after a reset", () => {
    const state = createGestureState();
    startGesture(state, "closeDoor", T0, DURATION_MS);
    resetGesture(state);
    expect(state.kind).toBeNull();
    expect(gestureProgress(state, T0 + DURATION_MS)).toBe(0);
  });
});

describe("doorPushedShut", () => {
  it("is false before the hand has reached the door, true from then on, also after the gesture", () => {
    const state = createGestureState();
    expect(doorPushedShut(state, T0)).toBe(false);
    startGesture(state, "closeDoor", T0, DURATION_MS);
    expect(doorPushedShut(state, T0)).toBe(false);
    expect(doorPushedShut(state, T0 + DURATION_MS * (pushAt - 0.05))).toBe(false);
    expect(doorPushedShut(state, T0 + DURATION_MS * pushAt)).toBe(true);
    expect(doorPushedShut(state, T0 + DURATION_MS * 10)).toBe(true);
  });

  it("is false again once the gesture is reset (a new exit starts with the door as it is)", () => {
    const state = createGestureState();
    startGesture(state, "closeDoor", T0, DURATION_MS);
    resetGesture(state);
    expect(doorPushedShut(state, T0 + DURATION_MS * 10)).toBe(false);
  });
});

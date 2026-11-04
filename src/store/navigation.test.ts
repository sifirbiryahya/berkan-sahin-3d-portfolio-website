import { beforeEach, describe, expect, it } from "vitest";

import { NAVIGATION_PHASES, useNavigationStore } from "./navigation";

beforeEach(() => {
  useNavigationStore.getState().reset();
});

describe("navigation store (skeleton)", () => {
  it("defines the six phases of the square <-> house flow, in order", () => {
    expect(NAVIGATION_PHASES).toEqual([
      "idle",
      "moving",
      "approachingDoor",
      "entering",
      "inside",
      "exiting",
    ]);
  });

  it("starts idle with no target house", () => {
    expect(useNavigationStore.getState()).toMatchObject({ phase: "idle", targetHouseId: null });
  });

  it("sets a phase together with its target house, and clears the target by default", () => {
    useNavigationStore.getState().setPhase("approachingDoor", "cv");
    expect(useNavigationStore.getState()).toMatchObject({
      phase: "approachingDoor",
      targetHouseId: "cv",
    });

    useNavigationStore.getState().setPhase("idle");
    expect(useNavigationStore.getState().targetHouseId).toBeNull();
  });

  it("reset returns to idle", () => {
    useNavigationStore.getState().setPhase("inside", "about");
    useNavigationStore.getState().reset();

    expect(useNavigationStore.getState().phase).toBe("idle");
  });
});

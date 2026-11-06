import { describe, expect, it } from "vitest";

import { TRANSITION_TEXT } from "@/config/transition";

import { transitionAnnouncement } from "./transitionAnnouncement";

describe("transitionAnnouncement", () => {
  it("says nothing without a sequence", () => {
    expect(transitionAnnouncement("idle", null)).toBe("");
    expect(transitionAnnouncement("inside", null, "CV")).toBe("");
  });

  it("announces the entry when it starts (naming the house), and the page when it opens", () => {
    expect(transitionAnnouncement("entering", { kind: "enter", stage: "run" }, "CV")).toBe(
      `CV: ${TRANSITION_TEXT.entering}`,
    );
    expect(transitionAnnouncement("entering", { kind: "enter", stage: "committed" }, "CV")).toBe(
      `CV: ${TRANSITION_TEXT.entering}`,
    );
    expect(transitionAnnouncement("entering", { kind: "enter", stage: "run" })).toBe(
      TRANSITION_TEXT.entering,
    );
    expect(transitionAnnouncement("inside", { kind: "enter", stage: "reveal" }, "CV")).toBe(
      TRANSITION_TEXT.arrived,
    );
  });

  it("announces the exit from the click until the page has been left, and the square at the end", () => {
    for (const stage of ["cover", "committed"] as const) {
      expect(transitionAnnouncement("exiting", { kind: "exit", stage }, "CV")).toBe(
        TRANSITION_TEXT.exiting,
      );
    }
    expect(transitionAnnouncement("exiting", { kind: "exit", stage: "reveal" }, "CV")).toBe(
      TRANSITION_TEXT.backOnSquare,
    );
  });

  it("is silent while the exit waits for the scene: the loading screen speaks for itself", () => {
    expect(transitionAnnouncement("exiting", { kind: "exit", stage: "waiting" }, "CV")).toBe("");
  });

  it("says nothing for an exit sequence outside the exiting phase", () => {
    expect(transitionAnnouncement("idle", { kind: "exit", stage: "reveal" })).toBe("");
  });
});

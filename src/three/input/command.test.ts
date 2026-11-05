import { describe, expect, it } from "vitest";

import { NAVIGATION_PHASES } from "@/store/navigation";

import { decideCommand, hoverTarget, isPlainLeftClick } from "./command";

const house = { kind: "house", houseId: "cv" } as const;
const ground = { kind: "ground", point: { x: 3, z: 4 } } as const;

describe("decideCommand", () => {
  it("means 'enter' for a house, wherever the click was on it", () => {
    for (const allowGround of [true, false]) {
      expect(decideCommand(house, "idle", allowGround)).toEqual({ kind: "enter", houseId: "cv" });
    }
  });

  it("means 'walk' for the ground only when ground commands are allowed", () => {
    expect(decideCommand(ground, "idle", true)).toEqual({ kind: "walk", point: { x: 3, z: 4 } });
    expect(decideCommand(ground, "idle", false)).toBeNull();
  });

  it("means nothing for an empty pick", () => {
    expect(decideCommand(null, "idle", true)).toBeNull();
  });

  it("is free while idle, walking or at the door, and shut while entering, inside or exiting", () => {
    for (const phase of NAVIGATION_PHASES) {
      const free = phase === "idle" || phase === "moving" || phase === "approachingDoor";
      expect(decideCommand(house, phase, true) !== null, phase).toBe(free);
      expect(decideCommand(ground, phase, true) !== null, phase).toBe(free);
    }
  });
});

describe("hoverTarget", () => {
  it("is the house under the pointer while the character is free", () => {
    expect(hoverTarget(house, "idle")).toBe("cv");
    expect(hoverTarget(house, "moving")).toBe("cv");
  });

  it("is nothing over the ground, over nothing, or while the overlay is up", () => {
    expect(hoverTarget(ground, "idle")).toBeNull();
    expect(hoverTarget(null, "idle")).toBeNull();
    expect(hoverTarget(house, "entering")).toBeNull();
    expect(hoverTarget(house, "inside")).toBeNull();
  });
});

describe("isPlainLeftClick", () => {
  it("is the primary button without control", () => {
    expect(isPlainLeftClick({ button: 0, ctrlKey: false })).toBe(true);
  });

  it("is not a control-click (a right click on macOS) or another button", () => {
    expect(isPlainLeftClick({ button: 0, ctrlKey: true })).toBe(false);
    expect(isPlainLeftClick({ button: 1, ctrlKey: false })).toBe(false);
    expect(isPlainLeftClick({ button: 2, ctrlKey: false })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { NAVIGATION_PHASES } from "@/store/navigation";

import {
  decideAtStall,
  decideCommand,
  decideInArena,
  hoverTarget,
  hoversTarget,
  isPlainLeftClick,
} from "./command";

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

  it("is free while idle, walking or at the door, and shut while entering or inside", () => {
    for (const phase of NAVIGATION_PHASES) {
      const free = phase === "idle" || phase === "moving" || phase === "approachingDoor";
      const queues = phase === "exiting";
      expect(decideCommand(house, phase, true) !== null, phase).toBe(free || queues);
      expect(decideCommand(ground, phase, true) !== null, phase).toBe(free || queues);
    }
  });

  it("queues only during the exit: the walk and enter commands never come out of it", () => {
    for (const phase of NAVIGATION_PHASES) {
      for (const result of [house, ground]) {
        const kind = decideCommand(result, phase, true)?.kind;
        expect(kind === "queue", phase).toBe(phase === "exiting");
        if (phase === "exiting") expect(kind === "walk" || kind === "enter").toBe(false);
      }
    }
  });

  it("puts a house pick on hold while exiting, wherever it was clicked on the house", () => {
    for (const allowGround of [true, false]) {
      expect(decideCommand(house, "exiting", allowGround)).toEqual({
        kind: "queue",
        request: { kind: "house", houseId: "cv" },
      });
    }
  });

  it("puts a ground pick on hold while exiting, as a plain copy of the point", () => {
    const command = decideCommand(ground, "exiting", true);
    expect(command).toEqual({ kind: "queue", request: { kind: "ground", x: 3, z: 4 } });
    // The request is data of its own: it does not alias the pick's point.
    expect(command?.kind === "queue" ? command.request : null).not.toBe(ground.point);
  });

  it("ignores a ground pick that does not ask for a walk (a mouse's left click) while exiting", () => {
    expect(decideCommand(ground, "exiting", false)).toBeNull();
    expect(decideCommand(null, "exiting", true)).toBeNull();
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

describe("seats and animals (stage 11)", () => {
  const target = {
    kind: "target",
    target: { kind: "animal", animalId: "cat:ginger" },
    point: { x: 1, z: 2 },
  } as const;

  it("means 'visit' for a left or a right click while the character is free", () => {
    for (const allowGround of [true, false]) {
      expect(decideCommand(target, "idle", allowGround)).toEqual({
        kind: "visit",
        target: target.target,
      });
    }
  });

  it("is only a place on the ground while the exit runs, and nothing while inside", () => {
    expect(decideCommand(target, "exiting", true)).toEqual({
      kind: "queue",
      request: { kind: "ground", x: 1, z: 2 },
    });
    expect(decideCommand(target, "inside", true)).toBeNull();
  });

  it("turns the cursor into a pointer, but lights up no house", () => {
    expect(hoversTarget(target, "idle")).toBe(true);
    expect(hoversTarget(target, "inside")).toBe(false);
    expect(hoverTarget(target, "idle")).toBeNull();
  });
});

describe("a click in the middle of something (stage 18)", () => {
  const ship = {
    kind: "target",
    target: { kind: "ride", rideId: "ship" },
    point: { x: 1, z: 2 },
  } as const;

  it("drives the bumper car on the floor, whatever stands behind the point", () => {
    for (const result of [null, ground, house, ship]) {
      expect(decideInArena(result, true, false)).toBe("act");
    }
  });

  it("does not end the round on a click beside the arena or on the own car", () => {
    expect(decideInArena(null, false, false)).toBe("stay");
    expect(decideInArena(ground, false, false)).toBe("stay");
    expect(decideInArena(ship, false, true)).toBe("stay");
  });

  it("gets the character out of the car for a house or another attraction", () => {
    expect(decideInArena(house, false, false)).toBe("leave");
    expect(decideInArena(ship, false, false)).toBe("leave");
  });

  it("throws at the board, and leaves the stall only while no game is on", () => {
    expect(decideAtStall(true, true)).toBe("act");
    expect(decideAtStall(true, false)).toBe("act");
    expect(decideAtStall(false, true)).toBe("stay");
    expect(decideAtStall(false, false)).toBe("leave");
  });
});

import { describe, expect, it } from "vitest";

import { INTERACTION } from "@/config/interaction";
import type { HouseId } from "@/config/routes";
import { degToRad } from "@/lib/geometry";
import type { NavigationPhase, Sequence } from "@/store/navigation";

import { doorAngleRad, easeOpening, exitDoorSnap, isDoorOpen, wantsDoorOpen } from "./doorMotion";

const { door } = INTERACTION;
const NEAR = door.openDistanceM / 2;
const FAR = door.openDistanceM * 2;

describe("wantsDoorOpen", () => {
  const plain = (phase: NavigationPhase, targetHouseId: HouseId | null) =>
    ({ phase, targetHouseId, sequence: null }) as const;
  const exiting = (stage: Sequence["stage"]) =>
    ({
      phase: "exiting",
      targetHouseId: "cv",
      sequence: {
        seqId: 1,
        kind: "exit",
        stage,
        reduced: false,
        startedAtMs: 0,
        committedAtMs: 0,
        revealAtMs: stage === "reveal" ? 0 : null,
      },
    }) as const;

  it("opens for the target house once the character is near, while walking, at the door or entering", () => {
    for (const phase of ["moving", "approachingDoor", "entering"] as const) {
      expect(wantsDoorOpen(plain(phase, "cv"), "cv", NEAR)).toBe(true);
    }
  });

  it("stays shut while the character is still far away", () => {
    expect(wantsDoorOpen(plain("moving", "cv"), "cv", FAR)).toBe(false);
  });

  it("stays shut for every other house", () => {
    expect(wantsDoorOpen(plain("entering", "cv"), "posts", NEAR)).toBe(false);
  });

  it("stays shut when nobody heads for a house, when idle and when inside", () => {
    expect(wantsDoorOpen(plain("idle", null), "cv", NEAR)).toBe(false);
    expect(wantsDoorOpen(plain("moving", null), "cv", NEAR)).toBe(false);
    for (const phase of ["idle", "inside"] as const) {
      expect(wantsDoorOpen(plain(phase, "cv"), "cv", NEAR)).toBe(false);
    }
  });

  it("on the way out the door is wanted open once the scene is awaited, not while the interior is covered", () => {
    for (const stage of ["cover", "committed"] as const) {
      expect(wantsDoorOpen(exiting(stage), "cv", NEAR)).toBe(false);
    }
    for (const stage of ["waiting", "reveal"] as const) {
      expect(wantsDoorOpen(exiting(stage), "cv", NEAR)).toBe(true);
      expect(wantsDoorOpen(exiting(stage), "posts", NEAR)).toBe(false);
    }
  });

  it("opens exactly at the configured distance", () => {
    const state = plain("moving", "cv");
    expect(wantsDoorOpen(state, "cv", door.openDistanceM)).toBe(true);
    expect(wantsDoorOpen(state, "cv", door.openDistanceM + 0.01)).toBe(false);
  });
});

describe("exitDoorSnap", () => {
  const exiting = (stage: Sequence["stage"]) =>
    ({
      phase: "exiting",
      targetHouseId: "cv",
      sequence: {
        seqId: 1,
        kind: "exit",
        stage,
        reduced: false,
        startedAtMs: 0,
        committedAtMs: 0,
        revealAtMs: null,
      },
    }) as const;

  it("opens the target door and shuts the rest, at once, while the scene is awaited", () => {
    expect(exitDoorSnap(exiting("waiting"), "cv")).toBe(1);
    for (const other of ["about", "posts", "contact"] as const) {
      expect(exitDoorSnap(exiting("waiting"), other)).toBe(0);
    }
  });

  it("applies at no other time", () => {
    for (const stage of ["cover", "committed", "reveal"] as const) {
      expect(exitDoorSnap(exiting(stage), "cv")).toBeNull();
    }
    expect(exitDoorSnap({ phase: "idle", targetHouseId: null, sequence: null }, "cv")).toBeNull();
    expect(exitDoorSnap({ phase: "inside", targetHouseId: "cv", sequence: null }, "cv")).toBeNull();
  });
});

describe("easeOpening", () => {
  it("moves towards the target without overshooting", () => {
    let opening = 0;
    for (let i = 0; i < 600; i += 1) {
      opening = easeOpening(opening, 1, 1 / 60, false);
      expect(opening).toBeLessThanOrEqual(1);
    }
    expect(opening).toBeGreaterThan(0.99);
  });

  it("closes again and snaps to exactly shut below the threshold", () => {
    let opening = 1;
    for (let i = 0; i < 1200; i += 1) opening = easeOpening(opening, 0, 1 / 60, false);
    expect(opening).toBe(0);
  });

  it("is frame-rate independent", () => {
    let slow = 0;
    for (let i = 0; i < 30; i += 1) slow = easeOpening(slow, 1, 1 / 30, false);
    let fast = 0;
    for (let i = 0; i < 120; i += 1) fast = easeOpening(fast, 1, 1 / 120, false);
    expect(slow).toBeCloseTo(fast, 5);
  });

  it("jumps straight to the target under reduced motion", () => {
    expect(easeOpening(0, 1, 1 / 60, true)).toBe(1);
    expect(easeOpening(1, 0, 1 / 60, true)).toBe(0);
  });

  it("does not move when it is already there", () => {
    expect(easeOpening(1, 1, 1 / 60, false)).toBe(1);
    expect(easeOpening(0, 0, 1 / 60, false)).toBe(0);
  });
});

describe("doorAngleRad and isDoorOpen", () => {
  it("is zero shut and the configured angle fully open, swinging out (negative about y)", () => {
    expect(doorAngleRad(0)).toBeCloseTo(0);
    expect(doorAngleRad(1)).toBeCloseTo(-degToRad(door.openAngleDeg));
  });

  it("counts a door as open from the configured opening", () => {
    expect(isDoorOpen(door.openedAt)).toBe(true);
    expect(isDoorOpen(door.openedAt - 0.01)).toBe(false);
  });
});

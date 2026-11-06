import { describe, expect, it } from "vitest";

import { INTERACTION } from "@/config/interaction";
import { HOUSES, type HouseId } from "@/config/routes";
import { TRANSITION } from "@/config/transition";
import { WORLD_HOUSES } from "@/config/world";
import { degToRad } from "@/lib/geometry";
import {
  INITIAL_NAVIGATION_STATE,
  NAVIGATION_PHASES,
  transition,
  type NavigationEvent,
  type NavigationPhase,
  type NavigationState,
  type Sequence,
} from "@/store/navigation";

import {
  createGestureState,
  doorPushedShut,
  startGesture,
  type GestureState,
} from "../character/gesture";
import {
  doorAngleRad,
  easeOpening,
  exitDoorSnap,
  hasPassedDoor,
  isDoorOpen,
  wantsDoorOpen,
} from "./doorMotion";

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

describe("shutting the door behind the character", () => {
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

  it("on the way in the door stays open until the character has passed it, then wants to shut", () => {
    expect(wantsDoorOpen(plain("entering", "cv"), "cv", NEAR, false)).toBe(true);
    expect(wantsDoorOpen(plain("entering", "cv"), "cv", NEAR, true)).toBe(false);
  });

  it("walking up to the door never shuts it, whatever the character's position says", () => {
    for (const phase of ["moving", "approachingDoor"] as const) {
      expect(wantsDoorOpen(plain(phase, "cv"), "cv", NEAR, true, true)).toBe(true);
    }
  });

  it("on the way out the door stays open until the hand has pushed it, then wants to shut", () => {
    expect(wantsDoorOpen(exiting("reveal"), "cv", NEAR, false, false)).toBe(true);
    expect(wantsDoorOpen(exiting("reveal"), "cv", NEAR, false, true)).toBe(false);
    // Waiting for the scene, the door is snapped open regardless (the push has not happened).
    expect(exitDoorSnap(exiting("waiting"), "cv")).toBe(1);
  });

  describe("hasPassedDoor", () => {
    const house = WORLD_HOUSES.cv;
    const yaw = degToRad(house.yawDeg);
    const along = (metres: number) => ({
      x: house.doorPoint.x + Math.sin(yaw) * metres,
      z: house.doorPoint.z + Math.cos(yaw) * metres,
    });

    it("is false in front of the door plane and true on it and beyond", () => {
      const front = along(2);
      expect(hasPassedDoor(front.x, front.z, house.doorPoint, house.yawDeg, false)).toBe(false);
      const justBefore = along(door.closeAtPlaneM + 0.05);
      expect(hasPassedDoor(justBefore.x, justBefore.z, house.doorPoint, house.yawDeg, false)).toBe(
        false,
      );
      const onPlane = along(door.closeAtPlaneM);
      expect(hasPassedDoor(onPlane.x, onPlane.z, house.doorPoint, house.yawDeg, false)).toBe(true);
      const inside = along(-0.35);
      expect(hasPassedDoor(inside.x, inside.z, house.doorPoint, house.yawDeg, false)).toBe(true);
    });

    it("only counts distance across the plane, not along the facade", () => {
      const sideways = {
        x: house.doorPoint.x + Math.cos(yaw) * 3 + Math.sin(yaw) * 2,
        z: house.doorPoint.z - Math.sin(yaw) * 3 + Math.cos(yaw) * 2,
      };
      expect(hasPassedDoor(sideways.x, sideways.z, house.doorPoint, house.yawDeg, false)).toBe(
        false,
      );
    });

    it("counts a hidden character (reduced motion hides it at once, in front of the door)", () => {
      const front = along(2);
      expect(hasPassedDoor(front.x, front.z, house.doorPoint, house.yawDeg, true)).toBe(true);
    });
  });

  it("shuts faster than it opens, frame-rate independently, and ends exactly shut", () => {
    const secondsToShut = (rate: 0 | 1, from: number) => {
      let opening = from;
      let frames = 0;
      while (opening !== rate && frames < 2000) {
        opening = easeOpening(opening, rate, 1 / 60, false);
        frames += 1;
      }
      return frames / 60;
    };
    expect(secondsToShut(0, 1)).toBeLessThan(secondsToShut(1, 0));
    let slow = 1;
    for (let i = 0; i < 15; i += 1) slow = easeOpening(slow, 0, 1 / 30, false);
    let fast = 1;
    for (let i = 0; i < 60; i += 1) fast = easeOpening(fast, 0, 1 / 120, false);
    expect(slow).toBeCloseTo(fast, 5);
  });
});

/** A door as the controller drives it: each frame, the wanted opening eases the real one. */
function frames(
  opening: number,
  seconds: number,
  wants: (elapsedS: number) => boolean,
  reducedMotion = false,
): number {
  const frameS = 1 / 60;
  let value = opening;
  for (let i = 0; i < Math.round(seconds / frameS); i += 1) {
    value = easeOpening(value, wants(i * frameS) ? 1 : 0, frameS, reducedMotion);
  }
  return value;
}

describe("the door on the way out is shut by the push, during the gesture", () => {
  const T0 = 10_000;
  const { closeDoorMs } = TRANSITION.exit;
  const revealed: Pick<NavigationState, "phase" | "targetHouseId" | "sequence"> = {
    phase: "exiting",
    targetHouseId: "cv",
    sequence: {
      seqId: 1,
      kind: "exit",
      stage: "reveal",
      reduced: false,
      startedAtMs: T0 - 2000,
      committedAtMs: T0 - 1500,
      revealAtMs: T0,
    },
  };

  /** The controller's decision for the cv door at `nowMs` for a gesture started at `T0`. */
  const wantsAt = (gesture: GestureState, nowMs: number) =>
    wantsDoorOpen(revealed, "cv", NEAR, false, doorPushedShut(gesture, nowMs));

  it("is open through the approach, closing begins at the push and the door is shut when the gesture ends", () => {
    const gesture = createGestureState();
    expect(wantsAt(gesture, T0)).toBe(true);
    startGesture(gesture, "closeDoor", T0, closeDoorMs);
    // Before the hand arrives the door has not moved.
    const beforePush = frames(1, 0.05, (s) => wantsAt(gesture, T0 + s * 1000));
    expect(beforePush).toBe(1);
    // By the end of the gesture it is (nearly) shut, shortly after exactly shut, and stays shut.
    const atEnd = frames(1, closeDoorMs / 1000, (s) => wantsAt(gesture, T0 + s * 1000));
    expect(atEnd).toBeLessThan(0.15);
    const settled = frames(1, closeDoorMs / 1000 + 1, (s) => wantsAt(gesture, T0 + s * 1000));
    expect(settled).toBe(0);
  });

  it("does not swing open again when the gesture is over but the exit has not ended yet", () => {
    const gesture = createGestureState();
    startGesture(gesture, "closeDoor", T0, closeDoorMs);
    let opening = 1;
    let reopened = false;
    for (let i = 0; i < 300; i += 1) {
      const nowMs = T0 + (i / 60) * 1000;
      const before = opening;
      opening = easeOpening(opening, wantsAt(gesture, nowMs) ? 1 : 0, 1 / 60, false);
      if (nowMs > T0 + closeDoorMs && opening > before) reopened = true;
    }
    expect(reopened).toBe(false);
    expect(opening).toBe(0);
  });

  it("under reduced motion the door is shut at once when it is pushed (or the exit ends)", () => {
    expect(frames(1, 1 / 60, () => false, true)).toBe(0);
    expect(frames(0, 1 / 60, () => true, true)).toBe(1);
  });
});

describe("no door is left open: cancel, back, refresh, double click", () => {
  const events = (list: readonly NavigationEvent[], from = INITIAL_NAVIGATION_STATE) =>
    list.reduce(transition, from);
  const wanted = (state: NavigationState, id: HouseId) =>
    wantsDoorOpen(state, id, NEAR, false, false);
  const SETTLE_S = 3;

  it("a walk cancelled with the door open lets it shut and keeps it shut", () => {
    const walking = events([{ type: "NAV_CLICKED", houseId: "cv" }]);
    expect(wanted(walking, "cv")).toBe(true);
    const cancelled = transition(walking, { type: "CANCEL" });
    expect(cancelled.phase).toBe("idle");
    for (const house of HOUSES) expect(wanted(cancelled, house.id)).toBe(false);
    expect(frames(1, SETTLE_S, () => wanted(cancelled, "cv"))).toBe(0);
  });

  it("choosing another house while walking opens only the new one", () => {
    const walking = events([
      { type: "NAV_CLICKED", houseId: "cv" },
      { type: "NAV_CLICKED", houseId: "posts" },
    ]);
    expect(walking.targetHouseId).toBe("posts");
    expect(wanted(walking, "cv")).toBe(false);
    expect(wanted(walking, "posts")).toBe(true);
  });

  it("a double click on the same house changes nothing", () => {
    const first = events([{ type: "NAV_CLICKED", houseId: "cv" }]);
    const second = transition(first, { type: "NAV_CLICKED", houseId: "cv" });
    expect(second).toBe(first);
    const entering = events(
      [
        { type: "ARRIVED" },
        { type: "DOOR_OPENED", atMs: 1000, reduced: false },
        { type: "NAV_CLICKED", houseId: "about" },
        { type: "GO_HOME" },
        { type: "CANCEL" },
      ],
      first,
    );
    // Nothing during the entry can redirect it: the same door stays the wanted one.
    expect(entering.phase).toBe("entering");
    expect(entering.targetHouseId).toBe("cv");
    expect(wanted(entering, "about")).toBe(false);
  });

  it("the browser back button during the cover or the push leaves the exit's door rules intact", () => {
    // Entered, pushed, then back to "/": the exit waits for the scene with the door snapped open,
    // then reveals; every other door is shut and the target one is the only one wanted open.
    const inside = events([
      { type: "NAV_CLICKED", houseId: "posts" },
      { type: "ARRIVED" },
      { type: "DOOR_OPENED", atMs: 1000, reduced: false },
      { type: "SEQUENCE_COMMIT", seqId: 1, atMs: 1000 + TRANSITION.enter.commitMs },
      {
        type: "ROUTE_CHANGED",
        pathname: "/",
        scene: "ready",
        atMs: 2100,
        reduced: false,
      },
    ]);
    expect(inside.phase).toBe("exiting");
    expect(inside.sequence?.stage).toBe("waiting");
    expect(exitDoorSnap(inside, "posts")).toBe(1);
    for (const house of HOUSES) {
      if (house.id !== "posts") expect(exitDoorSnap(inside, house.id)).toBe(0);
    }
    const revealed = transition(inside, { type: "SCENE_READY", atMs: 2200 });
    expect(wanted(revealed, "posts")).toBe(true);
    // ... and once the exit is done every door is wanted shut again.
    const done = transition(revealed, {
      type: "SEQUENCE_DONE",
      seqId: revealed.sequence?.seqId ?? 0,
      atMs: 2200 + TRANSITION.exit.doneMs,
    });
    expect(done.phase).toBe("idle");
    for (const house of HOUSES) expect(wanted(done, house.id)).toBe(false);
  });

  it("a refresh mid-exit starts from a fresh machine: every door is wanted shut", () => {
    for (const house of HOUSES) expect(wanted(INITIAL_NAVIGATION_STATE, house.id)).toBe(false);
  });

  it("in idle and inside no door is ever wanted open, whatever the character does", () => {
    for (const phase of ["idle", "inside"] as const) {
      for (const target of [null, ...HOUSES.map((house) => house.id)]) {
        for (const house of HOUSES) {
          for (const passed of [false, true]) {
            for (const pushed of [false, true]) {
              expect(
                wantsDoorOpen(
                  { phase, targetHouseId: target, sequence: null },
                  house.id,
                  0,
                  passed,
                  pushed,
                ),
              ).toBe(false);
            }
          }
        }
      }
    }
  });

  it("only the target house is ever wanted open, in every phase", () => {
    for (const phase of NAVIGATION_PHASES) {
      for (const house of HOUSES) {
        const state = { phase, targetHouseId: "cv", sequence: null } as const;
        if (house.id !== "cv") expect(wantsDoorOpen(state, house.id, 0, false, false)).toBe(false);
      }
    }
  });
});

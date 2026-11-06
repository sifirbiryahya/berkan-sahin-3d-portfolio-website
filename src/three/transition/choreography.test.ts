import { describe, expect, it } from "vitest";

import { HOUSES, type HouseId } from "@/config/routes";
import { TRANSITION } from "@/config/transition";
import { degToRad } from "@/lib/geometry";
import type { Sequence } from "@/store/navigation";

import { createFollower, startPath, stepFollower } from "../movement/follower";
import { doorExitPose, doorwayPose } from "../interaction/spawn";

import { FRESH_FLAGS, characterAction, sceneReadyForReveal } from "./choreography";

const T0 = 20_000;
const { exit } = TRANSITION;

function sequence(overrides: Partial<Sequence>): Sequence {
  return {
    seqId: 1,
    kind: "enter",
    stage: "run",
    reduced: false,
    startedAtMs: T0,
    committedAtMs: null,
    revealAtMs: null,
    ...overrides,
  };
}

describe("characterAction: the entry", () => {
  it("walks in at the start of the run, once, then disappears when it stops walking", () => {
    const run = sequence({});
    expect(characterAction(run, T0, FRESH_FLAGS, false)).toBe("walkIn");

    const walking = { ...FRESH_FLAGS, walkedIn: true };
    expect(characterAction(run, T0 + 300, walking, true)).toBeNull();
    expect(characterAction(run, T0 + 700, walking, false)).toBe("hide");
    expect(characterAction(run, T0 + 800, { ...walking, hidden: true }, false)).toBeNull();
  });

  it("keeps the same plan once the push was issued", () => {
    const committed = sequence({ stage: "committed", committedAtMs: T0 + 1000 });
    expect(characterAction(committed, T0 + 1100, FRESH_FLAGS, false)).toBe("walkIn");
  });

  it("under reduced motion nobody walks: the character is gone at once", () => {
    expect(characterAction(sequence({ reduced: true }), T0, FRESH_FLAGS, false)).toBe("hide");
  });

  it("does nothing while the page reveals itself", () => {
    expect(
      characterAction(
        sequence({ stage: "reveal", revealAtMs: T0 + 1000 }),
        T0 + 1100,
        FRESH_FLAGS,
        false,
      ),
    ).toBeNull();
  });
});

describe("characterAction: the exit", () => {
  const reveal = (overrides: Partial<Sequence> = {}) =>
    sequence({ kind: "exit", stage: "reveal", revealAtMs: T0, ...overrides });

  it("does nothing while the cover runs or the scene is awaited", () => {
    for (const stage of ["cover", "committed", "waiting"] as const) {
      expect(
        characterAction(sequence({ kind: "exit", stage }), T0 + 5000, FRESH_FLAGS, false),
      ).toBeNull();
    }
  });

  it("stays in the doorway until the door has had time to open, then comes out", () => {
    expect(characterAction(reveal(), T0 + exit.doorGateMs - 100, FRESH_FLAGS, false)).toBeNull();
    expect(characterAction(reveal(), T0 + exit.doorGateMs, FRESH_FLAGS, false)).toBe("emerge");
  });

  it("is done only when it has stopped walking and the time is up", () => {
    const out = { ...FRESH_FLAGS, emerged: true };
    expect(characterAction(reveal(), T0 + exit.doneMs, out, true)).toBeNull();
    expect(characterAction(reveal(), T0 + exit.doneMs - 300, out, false)).toBeNull();
    expect(characterAction(reveal(), T0 + exit.doneMs, out, false)).toBe("done");
  });

  it("under reduced motion it stands in front of the door at once and ends when the crossfade ends", () => {
    const quick = reveal({ reduced: true });
    expect(characterAction(quick, T0, FRESH_FLAGS, false)).toBe("placeOut");
    const placed = { ...FRESH_FLAGS, emerged: true };
    expect(characterAction(quick, T0 + 50, placed, false)).toBeNull();
    expect(characterAction(quick, T0 + TRANSITION.reduced.veilMs, placed, false)).toBe("done");
  });

  it("does nothing without a sequence", () => {
    expect(characterAction(null, T0, FRESH_FLAGS, false)).toBeNull();
  });
});

describe("sceneReadyForReveal", () => {
  const waiting = sequence({ kind: "exit", stage: "waiting" });

  it("waits for a scene that can run and for enough rendered frames", () => {
    expect(sceneReadyForReveal(waiting, "ready", TRANSITION.readyFrames)).toBe(true);
    expect(sceneReadyForReveal(waiting, "ready", TRANSITION.readyFrames - 1)).toBe(false);
    expect(sceneReadyForReveal(waiting, "pending", 99)).toBe(false);
    expect(sceneReadyForReveal(waiting, "dead", 99)).toBe(false);
  });

  it("only while the exit is waiting", () => {
    expect(sceneReadyForReveal(null, "ready", 99)).toBe(false);
    expect(sceneReadyForReveal(sequence({ kind: "exit", stage: "cover" }), "ready", 99)).toBe(
      false,
    );
    expect(
      sceneReadyForReveal(sequence({ kind: "exit", stage: "reveal", revealAtMs: T0 }), "ready", 99),
    ).toBe(false);
    expect(sceneReadyForReveal(sequence({ kind: "enter", stage: "committed" }), "ready", 99)).toBe(
      false,
    );
  });
});

describe("the walk through the door fits the configured times", () => {
  /** Steps a follower that starts in the doorway until it stops: how long the walk out takes. */
  function walkOutMs(houseId: HouseId): number {
    const start = doorwayPose(houseId);
    const end = doorExitPose(houseId);
    const follower = createFollower(start.point.x, start.point.z, degToRad(start.yawDeg));
    startPath(follower, [end.point]);
    const stepMs = 1000 / 60;
    let elapsed = 0;
    while (follower.moving && elapsed < 10_000) {
      stepFollower(follower, stepMs / 1000);
      elapsed += stepMs;
    }
    return elapsed;
  }

  it.each(HOUSES.map((house) => house.id))(
    "%s: the character is out of the doorway before the exit may end",
    (id) => {
      expect(exit.doorGateMs + walkOutMs(id)).toBeLessThanOrEqual(exit.doneMs);
    },
  );
});

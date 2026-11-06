import { describe, expect, it } from "vitest";

import { HOUSES, type HouseId } from "@/config/routes";
import { TRANSITION } from "@/config/transition";
import { degToRad } from "@/lib/geometry";
import type { Sequence } from "@/store/navigation";

import { createPlayerSim, stepTurn, turnPlayerTo } from "../character/playerSim";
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

  // The door has been pushed shut (the gesture ran its full length) well before `doneMs`.
  const shut = {
    ...FRESH_FLAGS,
    emerged: true,
    turnedAtMs: T0 + 300,
    closedAtMs: T0 + 300 + exit.turnToDoorMs,
  };

  it("is done only when it has stopped walking, the door is shut and the time is up", () => {
    expect(characterAction(reveal(), T0 + exit.doneMs, shut, true)).toBeNull();
    expect(characterAction(reveal(), T0 + exit.doneMs - 300, shut, false)).toBeNull();
    expect(characterAction(reveal(), T0 + exit.doneMs, shut, false)).toBe("done");
  });

  it("is not done while the door is still being pushed, however late it is", () => {
    const pushing = { ...shut, closedAtMs: T0 + exit.doneMs + 5000 };
    const closeEnds = pushing.closedAtMs + exit.closeDoorMs;
    expect(characterAction(reveal(), closeEnds - 50, pushing, false)).toBeNull();
    expect(characterAction(reveal(), closeEnds, pushing, false)).toBe("done");
  });

  it("when it has stopped it turns to the door; after the turn it pushes; each once", () => {
    const out = { ...FRESH_FLAGS, emerged: true };
    expect(characterAction(reveal(), T0 + 900, out, true)).toBeNull();
    expect(characterAction(reveal(), T0 + 900, out, false)).toBe("turnToDoor");

    const turning = { ...out, turnedAtMs: T0 + 900 };
    expect(
      characterAction(reveal(), T0 + 900 + exit.turnToDoorMs - 100, turning, false),
    ).toBeNull();
    expect(characterAction(reveal(), T0 + 900 + exit.turnToDoorMs, turning, false)).toBe(
      "closeDoor",
    );

    const pushing = { ...turning, closedAtMs: T0 + 900 + exit.turnToDoorMs };
    expect(characterAction(reveal(), pushing.closedAtMs + 10, pushing, false)).toBeNull();
  });

  it("does not push while it is still turning, however long the turn takes", () => {
    const out = { ...FRESH_FLAGS, emerged: true, turnedAtMs: T0 + 900 };
    const late = T0 + 900 + exit.turnToDoorMs * 10;
    expect(characterAction(reveal(), late, out, false, true)).toBeNull();
    expect(characterAction(reveal(), late, out, false, false)).toBe("closeDoor");
  });

  describe("a half turn on the spot (the worst case before the push)", () => {
    const HALF_TURN_DEG = 180;
    const LIMIT_MS = 5000;

    function halfTurnMs(frameMs: number): number {
      const sim = createPlayerSim({ x: 0, y: 0, z: 0 }, 0);
      turnPlayerTo(sim, HALF_TURN_DEG);
      let elapsed = 0;
      while (sim.turnTo !== null && elapsed < LIMIT_MS) {
        stepTurn(sim, frameMs / 1000);
        elapsed += frameMs;
      }
      return elapsed;
    }

    it.each([8, 16, 33, 50])(
      "at %i ms per frame it is over in well under two seconds",
      (frameMs) => {
        expect(halfTurnMs(frameMs)).toBeLessThan(2000);
      },
    );
  });

  it("never turns or pushes before it has come out of the doorway", () => {
    expect(characterAction(reveal(), T0 + exit.doorGateMs, FRESH_FLAGS, false)).toBe("emerge");
    expect(characterAction(reveal(), T0 + exit.doneMs, FRESH_FLAGS, false)).toBe("emerge");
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

describe("the whole exit, frame by frame", () => {
  const WALK_OUT_MS = 900;
  const LIMIT_MS = 20_000;

  /** Plays the bridge: asks every frame, acts once, and records what happened when. */
  function play(frameMs: number, overrides: Partial<Sequence> = {}, startFlags = FRESH_FLAGS) {
    const exitSequence = sequence({
      kind: "exit",
      stage: "reveal",
      revealAtMs: T0,
      ...overrides,
    });
    const flags = { ...startFlags };
    const log: { action: string; atMs: number }[] = [];
    let walkingUntil = -1;
    for (let now = T0; now < T0 + LIMIT_MS; now += frameMs) {
      const action = characterAction(exitSequence, now, flags, now < walkingUntil);
      if (action === null) continue;
      log.push({ action, atMs: now });
      if (action === "emerge") {
        flags.emerged = true;
        walkingUntil = now + WALK_OUT_MS;
      } else if (action === "placeOut") flags.emerged = true;
      else if (action === "turnToDoor") flags.turnedAtMs = now;
      else if (action === "closeDoor") flags.closedAtMs = now;
      else if (action === "done") break;
    }
    return log;
  }

  const names = (log: { action: string }[]) => log.map((entry) => entry.action);

  it.each([4, 16, 33, 100, 250])(
    "at %i ms per frame: out, turn, push, done, in this order and once each",
    (frameMs) => {
      const log = play(frameMs);
      expect(names(log)).toEqual(["emerge", "turnToDoor", "closeDoor", "done"]);
    },
  );

  it("is done only after the push has had its full length, and not before doneMs", () => {
    const log = play(16);
    const at = (name: string) => log.find((entry) => entry.action === name)?.atMs ?? Number.NaN;
    expect(at("turnToDoor")).toBeGreaterThanOrEqual(at("emerge") + WALK_OUT_MS);
    expect(at("closeDoor")).toBeGreaterThanOrEqual(at("turnToDoor") + exit.turnToDoorMs - 4);
    expect(at("done")).toBeGreaterThanOrEqual(at("closeDoor") + exit.closeDoorMs - 4);
    expect(at("done")).toBeGreaterThanOrEqual(T0 + exit.doneMs - 4);
  });

  it("the extra close step is short: the whole exit is over a few seconds after the reveal", () => {
    const MAX_EXIT_MS = 3000;
    const done = play(16).at(-1)?.atMs ?? Number.POSITIVE_INFINITY;
    expect(done - T0).toBeLessThanOrEqual(MAX_EXIT_MS);
  });

  it("does the same from a scene that was loaded in the middle of an exit (a refresh): nothing is skipped", () => {
    // The sequence started long ago on the wall clock, the flags are fresh: it still plays every step.
    const log = play(16, { revealAtMs: T0 - 10_000 });
    expect(names(log)).toEqual(["emerge", "turnToDoor", "closeDoor", "done"]);
  });

  it("under reduced motion there is no turn and no push: placed in front of the door, then done", () => {
    const log = play(16, { reduced: true });
    expect(names(log)).toEqual(["placeOut", "done"]);
    expect(log.at(-1)?.atMs).toBeLessThanOrEqual(T0 + TRANSITION.reduced.veilMs + 16);
  });

  it("a sequence that has ended (back or forward pressed mid-exit) asks for nothing", () => {
    expect(characterAction(null, T0 + 1000, { ...FRESH_FLAGS, emerged: true }, false)).toBeNull();
  });
});

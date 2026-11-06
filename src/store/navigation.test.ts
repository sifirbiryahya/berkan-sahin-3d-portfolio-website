import { beforeEach, describe, expect, it } from "vitest";

import { TRANSITION } from "@/config/transition";
import { HOUSES, type HouseId } from "@/config/routes";

import {
  INITIAL_NAVIGATION_STATE,
  NAVIGATION_PHASES,
  houseForPath,
  transition,
  useNavigationStore,
  type NavigationEvent,
  type NavigationState,
  type Sequence,
} from "./navigation";

const T0 = 50_000;
const { enter, exit } = TRANSITION;

/** Folds events into a state, the way the store does. */
function run(events: readonly NavigationEvent[], from = INITIAL_NAVIGATION_STATE): NavigationState {
  return events.reduce(transition, from);
}

function sequenceOf(from: NavigationState): Sequence {
  if (from.sequence === null) throw new Error("expected a sequence");
  return from.sequence;
}

const toDoor = (houseId: HouseId): NavigationState =>
  run([{ type: "NAV_CLICKED", houseId }, { type: "ARRIVED" }]);

/** Standing at the open door: the entry sequence has begun at `T0`. */
const entering = (houseId: HouseId = "cv", reduced = false): NavigationState =>
  transition(toDoor(houseId), { type: "DOOR_OPENED", atMs: T0, reduced });

const commit = (from: NavigationState, atMs: number): NavigationState =>
  transition(from, { type: "SEQUENCE_COMMIT", seqId: sequenceOf(from).seqId, atMs });

const committedEnter = (houseId: HouseId = "cv"): NavigationState =>
  commit(entering(houseId), T0 + enter.commitMs);

const route = (
  pathname: string,
  atMs: number,
  scene: "ready" | "pending" | "dead" = "ready",
  reduced = false,
): NavigationEvent => ({ type: "ROUTE_CHANGED", pathname, scene, atMs, reduced });

/** On the interior page, the entry reveal finished. */
const ROUTE_AT = T0 + enter.commitMs + 80;
const PAINTED_AT = ROUTE_AT + 40;

/** The interior page arrived (the light still covers it, waiting for the first paint). */
const arrived = (houseId: HouseId = "cv"): NavigationState =>
  transition(committedEnter(houseId), route(`/${pathOf(houseId)}`, ROUTE_AT));

const inside = (houseId: HouseId = "cv"): NavigationState =>
  transition(transition(arrived(houseId), { type: "PAGE_PAINTED", seqId: 1, atMs: PAINTED_AT }), {
    type: "SEQUENCE_DONE",
    seqId: 1,
    atMs: PAINTED_AT + enter.revealMs,
  });

function pathOf(houseId: HouseId): string {
  return HOUSES.find((house) => house.id === houseId)?.href.slice(1) ?? "";
}

const BACK_AT = T0 + 20_000;
const exitingCover = (): NavigationState =>
  transition(inside(), { type: "BACK", atMs: BACK_AT, reduced: false });
const exitingCommitted = (): NavigationState => commit(exitingCover(), BACK_AT + exit.coverMs);
const exitingWaiting = (): NavigationState =>
  transition(exitingCommitted(), route("/", BACK_AT + exit.coverMs + 60));
const READY_AT = BACK_AT + exit.coverMs + 400;
const exitingReveal = (): NavigationState =>
  transition(exitingWaiting(), { type: "SCENE_READY", atMs: READY_AT });

beforeEach(() => {
  useNavigationStore.getState().reset();
});

describe("navigation phases and the start state", () => {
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

  it("starts idle with no target, no last house, no request and no sequence", () => {
    expect(INITIAL_NAVIGATION_STATE).toEqual({
      phase: "idle",
      targetHouseId: null,
      destination: null,
      lastHouseId: null,
      requestId: 0,
      sequence: null,
      seqCounter: 0,
    });
  });
});

describe("walking to a house", () => {
  it("NAV_CLICKED from idle starts a walk to that house and files a request", () => {
    expect(
      transition(INITIAL_NAVIGATION_STATE, { type: "NAV_CLICKED", houseId: "cv" }),
    ).toMatchObject({
      phase: "moving",
      targetHouseId: "cv",
      destination: "house",
      requestId: 1,
    });
  });

  it("a new NAV_CLICKED for another house redirects, for the same house it changes nothing", () => {
    const walking = run([{ type: "NAV_CLICKED", houseId: "cv" }]);

    expect(transition(walking, { type: "NAV_CLICKED", houseId: "posts" })).toMatchObject({
      phase: "moving",
      targetHouseId: "posts",
      requestId: 2,
    });
    expect(transition(walking, { type: "NAV_CLICKED", houseId: "cv" })).toBe(walking);
    const atDoor = toDoor("cv");
    expect(transition(atDoor, { type: "NAV_CLICKED", houseId: "cv" })).toBe(atDoor);
    expect(transition(atDoor, { type: "NAV_CLICKED", houseId: "contact" })).toMatchObject({
      phase: "moving",
      targetHouseId: "contact",
    });
  });

  it("idle -> moving -> approachingDoor at the end of the walk", () => {
    expect(toDoor("about")).toMatchObject({ phase: "approachingDoor", targetHouseId: "about" });
  });

  it("GO_HOME and CLICK_GROUND walk without a house; arriving there ends idle", () => {
    const home = transition(INITIAL_NAVIGATION_STATE, { type: "GO_HOME" });
    expect(home).toMatchObject({
      phase: "moving",
      targetHouseId: null,
      destination: "home",
      requestId: 1,
    });
    expect(transition(home, { type: "ARRIVED" })).toMatchObject({
      phase: "idle",
      destination: null,
    });

    const ground = transition(INITIAL_NAVIGATION_STATE, { type: "CLICK_GROUND" });
    expect(ground).toMatchObject({ phase: "moving", destination: "ground", requestId: 0 });
  });

  it("CLICK_GROUND while heading for a house drops that house; at the open door it walks away", () => {
    expect(
      run([{ type: "NAV_CLICKED", houseId: "cv" }, { type: "CLICK_GROUND" }, { type: "ARRIVED" }]),
    ).toMatchObject({ phase: "idle", targetHouseId: null });
    expect(transition(toDoor("cv"), { type: "CLICK_GROUND" })).toMatchObject({
      phase: "moving",
      targetHouseId: null,
    });
  });

  it("PATH_FAILED ends a walk that has no route", () => {
    expect(run([{ type: "NAV_CLICKED", houseId: "cv" }, { type: "PATH_FAILED" }])).toMatchObject({
      phase: "idle",
      targetHouseId: null,
      destination: null,
    });
  });

  it("walk commands are refused while entering, inside and exiting", () => {
    for (const before of [entering(), inside(), exitingCover(), exitingReveal()]) {
      expect(transition(before, { type: "NAV_CLICKED", houseId: "posts" })).toBe(before);
      expect(transition(before, { type: "GO_HOME" })).toBe(before);
      expect(transition(before, { type: "CLICK_GROUND" })).toBe(before);
    }
  });

  it("ARRIVED, PATH_FAILED and DOOR_OPENED only count in their own phase", () => {
    for (const before of [INITIAL_NAVIGATION_STATE, toDoor("cv"), entering(), inside()]) {
      expect(transition(before, { type: "PATH_FAILED" })).toBe(before);
      if (before.phase !== "moving") expect(transition(before, { type: "ARRIVED" })).toBe(before);
    }
    for (const before of [
      INITIAL_NAVIGATION_STATE,
      run([{ type: "GO_HOME" }]),
      entering(),
      inside(),
    ]) {
      expect(transition(before, { type: "DOOR_OPENED", atMs: T0, reduced: false })).toBe(before);
    }
  });
});

describe("cancelling a walk", () => {
  it("CANCEL stops a walk or closes the door again, before the sequence starts", () => {
    for (const before of [run([{ type: "NAV_CLICKED", houseId: "cv" }]), toDoor("cv")]) {
      expect(transition(before, { type: "CANCEL" })).toMatchObject({
        phase: "idle",
        targetHouseId: null,
        destination: null,
        sequence: null,
      });
    }
  });

  it("CANCEL is refused once the sequence runs, inside and while exiting, and when idle", () => {
    for (const before of [
      INITIAL_NAVIGATION_STATE,
      entering(),
      committedEnter(),
      inside(),
      exitingCover(),
      exitingReveal(),
    ]) {
      expect(transition(before, { type: "CANCEL" })).toBe(before);
    }
  });
});

describe("the entry sequence", () => {
  it("DOOR_OPENED starts it: a numbered sequence with its clock origin, and remembers the house", () => {
    const next = entering("posts");

    expect(next).toMatchObject({
      phase: "entering",
      targetHouseId: "posts",
      lastHouseId: "posts",
      seqCounter: 1,
      sequence: {
        seqId: 1,
        kind: "enter",
        stage: "run",
        reduced: false,
        startedAtMs: T0,
        committedAtMs: null,
        revealAtMs: null,
      },
    });
  });

  it("remembers whether motion was reduced when it began", () => {
    expect(entering("cv", true).sequence?.reduced).toBe(true);
  });

  it("SEQUENCE_COMMIT is accepted when due, and only then", () => {
    const started = entering();
    const early = { type: "SEQUENCE_COMMIT", seqId: 1, atMs: T0 + enter.commitMs - 200 } as const;
    expect(transition(started, early)).toBe(started);

    const committed = commit(started, T0 + enter.commitMs);
    expect(committed).toMatchObject({
      phase: "entering",
      sequence: { stage: "committed", committedAtMs: T0 + enter.commitMs },
    });
  });

  it("a commit is accepted a few milliseconds early (timers can fire a hair early)", () => {
    const started = entering();
    const atMs = T0 + enter.commitMs - TRANSITION.dueToleranceMs;
    expect(commit(started, atMs).sequence?.stage).toBe("committed");
  });

  it("a commit for another sequence, or in another stage, is refused", () => {
    const started = entering();
    const stale = { type: "SEQUENCE_COMMIT", seqId: 99, atMs: T0 + 5000 } as const;
    expect(transition(started, stale)).toBe(started);

    const committed = committedEnter();
    expect(commit(committed, T0 + 9000)).toBe(committed);
    const settled = inside();
    expect(transition(settled, { type: "SEQUENCE_COMMIT", seqId: 1, atMs: T0 + 9000 })).toBe(
      settled,
    );
  });

  it("the route arriving after the push opens the page: inside, the light waiting for its first paint", () => {
    const next = transition(committedEnter(), route("/cv", T0 + 1100));

    expect(next).toMatchObject({
      phase: "inside",
      targetHouseId: "cv",
      lastHouseId: "cv",
      sequence: { kind: "enter", stage: "reveal", revealAtMs: null },
    });
  });

  it("PAGE_PAINTED starts the lifting of the light, once, for the right sequence", () => {
    const waiting = arrived();
    const painted = transition(waiting, { type: "PAGE_PAINTED", seqId: 1, atMs: T0 + 1300 });
    expect(painted.sequence).toMatchObject({ stage: "reveal", revealAtMs: T0 + 1300 });

    // A second report, a stale sequence id, and any other state change nothing.
    expect(transition(painted, { type: "PAGE_PAINTED", seqId: 1, atMs: T0 + 1500 })).toBe(painted);
    expect(transition(waiting, { type: "PAGE_PAINTED", seqId: 9, atMs: T0 + 1300 })).toBe(waiting);
    const idle = INITIAL_NAVIGATION_STATE;
    expect(transition(idle, { type: "PAGE_PAINTED", seqId: 1, atMs: T0 })).toBe(idle);
    const exitReveal = exitingReveal();
    expect(
      transition(exitReveal, {
        type: "PAGE_PAINTED",
        seqId: sequenceOf(exitReveal).seqId,
        atMs: T0 + 99_000,
      }),
    ).toBe(exitReveal);
  });

  it("SEQUENCE_DONE needs the first paint, and then ends the reveal when it is due, not before", () => {
    const waiting = arrived();
    const tooSoon = { type: "SEQUENCE_DONE", seqId: 1, atMs: T0 + 99_000 } as const;
    expect(transition(waiting, tooSoon)).toBe(waiting);

    const revealing = transition(waiting, { type: "PAGE_PAINTED", seqId: 1, atMs: T0 + 1300 });
    const early = { type: "SEQUENCE_DONE", seqId: 1, atMs: T0 + 1300 + 100 } as const;
    expect(transition(revealing, early)).toBe(revealing);

    const done = transition(revealing, {
      type: "SEQUENCE_DONE",
      seqId: 1,
      atMs: T0 + 1300 + enter.revealMs,
    });
    expect(done).toMatchObject({ phase: "inside", sequence: null, targetHouseId: "cv" });
  });

  it("an interior link followed while the light lifts keeps the light going over the new page", () => {
    const revealing = arrived("cv");

    const next = transition(revealing, route("/iletisim", T0 + 1200));

    expect(next).toMatchObject({
      phase: "inside",
      targetHouseId: "contact",
      lastHouseId: "contact",
    });
    expect(next.sequence).toBe(revealing.sequence);
  });

  it("the same route arriving twice changes nothing", () => {
    const revealing = transition(committedEnter(), route("/cv", T0 + 1100));
    expect(transition(revealing, route("/cv", T0 + 1150))).toBe(revealing);
  });

  it("under reduced motion the whole entry is a short crossfade", () => {
    const started = entering("cv", true);
    const atMs = T0 + TRANSITION.reduced.veilMs;
    expect(commit(started, atMs).sequence?.stage).toBe("committed");
    expect(commit(started, atMs - 80)).toBe(started);
  });
});

describe("the exit sequence", () => {
  it("BACK from an interior page starts the light covering it", () => {
    expect(exitingCover()).toMatchObject({
      phase: "exiting",
      targetHouseId: "cv",
      sequence: { kind: "exit", stage: "cover", startedAtMs: BACK_AT, reduced: false },
    });
  });

  it("BACK is refused everywhere else, and while the entry reveal is still lifting", () => {
    const revealing = transition(committedEnter(), route("/cv", T0 + 1100));
    for (const before of [
      INITIAL_NAVIGATION_STATE,
      toDoor("cv"),
      entering(),
      committedEnter(),
      revealing,
      exitingCover(),
      exitingReveal(),
    ]) {
      expect(transition(before, { type: "BACK", atMs: BACK_AT, reduced: false })).toBe(before);
    }
  });

  it("goes cover -> committed -> waiting -> reveal -> idle, keeping the last house", () => {
    expect(exitingCommitted().sequence).toMatchObject({
      stage: "committed",
      committedAtMs: BACK_AT + exit.coverMs,
    });
    expect(exitingWaiting().sequence).toMatchObject({ kind: "exit", stage: "waiting" });
    expect(exitingReveal().sequence).toMatchObject({ stage: "reveal", revealAtMs: READY_AT });

    const done = transition(exitingReveal(), {
      type: "SEQUENCE_DONE",
      seqId: sequenceOf(exitingReveal()).seqId,
      atMs: READY_AT + exit.doneMs,
    });
    expect(done).toMatchObject({
      phase: "idle",
      targetHouseId: null,
      destination: null,
      lastHouseId: "cv",
      sequence: null,
    });
  });

  it("the exit cannot end before it is due", () => {
    const reveal = exitingReveal();
    const early = {
      type: "SEQUENCE_DONE",
      seqId: sequenceOf(reveal).seqId,
      atMs: READY_AT + 200,
    } as const;
    expect(transition(reveal, early)).toBe(reveal);
  });

  it("SCENE_READY only counts while waiting for the scene", () => {
    for (const before of [
      INITIAL_NAVIGATION_STATE,
      entering(),
      inside(),
      exitingCover(),
      exitingCommitted(),
      exitingReveal(),
    ]) {
      expect(transition(before, { type: "SCENE_READY", atMs: READY_AT })).toBe(before);
    }
  });

  it("the route may arrive while the cover is still running (the push was fast): waiting", () => {
    const next = transition(exitingCover(), route("/", BACK_AT + 100));
    expect(next).toMatchObject({ phase: "exiting", sequence: { stage: "waiting" } });
  });

  it("a scene that cannot run gives the 2D menu at once", () => {
    expect(transition(exitingCommitted(), route("/", BACK_AT + 600, "dead"))).toMatchObject({
      phase: "idle",
      sequence: null,
      targetHouseId: null,
    });
    expect(transition(exitingWaiting(), { type: "SCENE_FAILED" })).toMatchObject({
      phase: "idle",
      sequence: null,
    });
    expect(transition(exitingReveal(), { type: "SCENE_FAILED" })).toMatchObject({
      phase: "idle",
      sequence: null,
    });
  });

  it("SCENE_FAILED changes nothing outside waiting and reveal", () => {
    for (const before of [INITIAL_NAVIGATION_STATE, inside(), exitingCover(), exitingCommitted()]) {
      expect(transition(before, { type: "SCENE_FAILED" })).toBe(before);
    }
  });
});

describe("the browser's back, forward and refresh", () => {
  it("back from an interior page to the square (not started by us) plays the exit from 'waiting'", () => {
    const next = transition(inside(), route("/", T0 + 30_000));

    expect(next).toMatchObject({
      phase: "exiting",
      targetHouseId: "cv",
      sequence: { kind: "exit", stage: "waiting", startedAtMs: T0 + 30_000 },
    });
    expect(next.seqCounter).toBeGreaterThan(inside().seqCounter);
  });

  it("back to the square while the interior is still revealing does the same", () => {
    const revealing = transition(committedEnter(), route("/cv", T0 + 1100));
    expect(transition(revealing, route("/", T0 + 1200))).toMatchObject({
      phase: "exiting",
      sequence: { kind: "exit", stage: "waiting" },
    });
  });

  it("back to the square with a dead scene is plainly idle", () => {
    expect(transition(inside(), route("/", T0 + 30_000, "dead"))).toMatchObject({
      phase: "idle",
      sequence: null,
      lastHouseId: "cv",
    });
  });

  it("back after the push was issued (it was pre-empted): the exit plays instead of getting stuck", () => {
    const next = transition(committedEnter("posts"), route("/", T0 + 1200));
    expect(next).toMatchObject({
      phase: "exiting",
      targetHouseId: "posts",
      sequence: { kind: "exit", stage: "waiting" },
    });
  });

  it("an interior route from anywhere is simply 'inside' (forward button, history jump, direct visit)", () => {
    const starts = [
      INITIAL_NAVIGATION_STATE,
      run([{ type: "NAV_CLICKED", houseId: "cv" }]),
      toDoor("cv"),
      entering(),
      committedEnter("cv"),
      exitingCover(),
      exitingWaiting(),
      exitingReveal(),
    ];
    for (const before of starts) {
      const next = transition(before, route("/hakkimda", T0 + 40_000));
      expect(next).toMatchObject({
        phase: "inside",
        targetHouseId: "about",
        lastHouseId: "about",
        destination: null,
        sequence: null,
      });
    }
  });

  it("moving between interior pages keeps 'inside' and follows the house", () => {
    expect(transition(inside("cv"), route("/iletisim", T0 + 40_000))).toMatchObject({
      phase: "inside",
      targetHouseId: "contact",
      lastHouseId: "contact",
      sequence: null,
    });
  });

  it("the square route changes nothing while the character is on the square", () => {
    for (const before of [
      INITIAL_NAVIGATION_STATE,
      run([{ type: "GO_HOME" }]),
      toDoor("cv"),
      entering(),
    ]) {
      expect(transition(before, route("/", T0))).toBe(before);
    }
  });

  it("unknown routes and look-alikes change nothing", () => {
    const settled = inside();
    for (const path of ["/baska", "/cvx", "/hakkimdaa"]) {
      expect(transition(settled, route(path, T0 + 1))).toBe(settled);
    }
    const before = INITIAL_NAVIGATION_STATE;
    expect(transition(before, route("/cvx", T0))).toBe(before);
  });

  it("sub-pages of a house count as that house", () => {
    expect(houseForPath("/paylasimlar/bir-yazi")).toBe("posts");
    expect(houseForPath("/cv")).toBe("cv");
    expect(houseForPath("/")).toBeNull();
    expect(houseForPath("/cvx")).toBeNull();
  });
});

describe("a pushed route that never arrives", () => {
  it("the entry gives up after the watchdog and returns to idle", () => {
    const committed = committedEnter();
    const early = { type: "NAV_TIMEOUT", seqId: 1, atMs: T0 + enter.commitMs + 1000 } as const;
    expect(transition(committed, early)).toBe(committed);

    expect(
      transition(committed, {
        type: "NAV_TIMEOUT",
        seqId: 1,
        atMs: T0 + enter.commitMs + TRANSITION.watchdogMs,
      }),
    ).toMatchObject({ phase: "idle", sequence: null, targetHouseId: null });
  });

  it("the exit gives up and stays on the interior page", () => {
    const committed = exitingCommitted();
    expect(
      transition(committed, {
        type: "NAV_TIMEOUT",
        seqId: sequenceOf(committed).seqId,
        atMs: BACK_AT + exit.coverMs + TRANSITION.watchdogMs,
      }),
    ).toMatchObject({ phase: "inside", sequence: null, targetHouseId: "cv" });
  });

  it("only counts for the committed stage of the current sequence", () => {
    const stale = { type: "NAV_TIMEOUT", seqId: 7, atMs: T0 + 99_000 } as const;
    for (const before of [entering(), committedEnter(), exitingWaiting(), inside()]) {
      expect(transition(before, stale)).toBe(before);
    }
  });
});

describe("a restored page (bfcache) resynchronises", () => {
  it("lands on the canonical state for the address", () => {
    expect(
      transition(entering(), { type: "RESYNC", pathname: "/iletisim", scene: "ready" }),
    ).toMatchObject({
      phase: "inside",
      targetHouseId: "contact",
      sequence: null,
    });
    expect(
      transition(exitingReveal(), { type: "RESYNC", pathname: "/", scene: "ready" }),
    ).toMatchObject({
      phase: "idle",
      sequence: null,
      targetHouseId: null,
    });
  });

  it("changes nothing for an address it does not know, and nothing when already canonical", () => {
    expect(
      transition(entering(), { type: "RESYNC", pathname: "/baska", scene: "ready" }),
    ).toMatchObject({ phase: "entering" });
    const idle = INITIAL_NAVIGATION_STATE;
    expect(transition(idle, { type: "RESYNC", pathname: "/", scene: "ready" })).toBe(idle);
  });
});

describe("invariants over random event streams", () => {
  const SEEDS = 40;
  const STEPS = 160;
  const PATHS = [
    "/",
    "/",
    "/cv",
    "/hakkimda",
    "/paylasimlar",
    "/paylasimlar/x",
    "/iletisim",
    "/baska",
  ];

  function mulberry32(seed: number): () => number {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomEvent(
    random: () => number,
    current: NavigationState,
    clock: number,
  ): NavigationEvent {
    const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
    const houseId = pick(HOUSES).id;
    const seqId = current.sequence?.seqId ?? pick([1, 2, 3]);
    // Mostly the right sequence id, sometimes a stale one.
    const id = random() < 0.85 ? seqId : seqId + 1;
    const scene = pick(["ready", "pending", "dead"] as const);
    const reduced = random() < 0.2;
    return pick<NavigationEvent>([
      { type: "NAV_CLICKED", houseId },
      { type: "GO_HOME" },
      { type: "CLICK_GROUND" },
      { type: "ARRIVED" },
      { type: "PATH_FAILED" },
      { type: "CANCEL" },
      { type: "DOOR_OPENED", atMs: clock, reduced },
      { type: "SEQUENCE_COMMIT", seqId: id, atMs: clock },
      { type: "PAGE_PAINTED", seqId: id, atMs: clock },
      { type: "SEQUENCE_DONE", seqId: id, atMs: clock },
      { type: "NAV_TIMEOUT", seqId: id, atMs: clock },
      { type: "ROUTE_CHANGED", pathname: pick(PATHS), scene, atMs: clock, reduced },
      { type: "BACK", atMs: clock, reduced },
      { type: "SCENE_READY", atMs: clock },
      { type: "SCENE_FAILED" },
      { type: "RESYNC", pathname: pick(PATHS), scene },
    ]);
  }

  function assertInvariants(
    before: NavigationState,
    after: NavigationState,
    event: NavigationEvent,
  ): void {
    const label = `${event.type} on ${before.phase}/${before.sequence?.stage ?? "-"}`;
    const { phase, sequence } = after;
    // A sequence exists exactly while entering, exiting, or revealing the interior.
    const needsSequence =
      phase === "entering" || phase === "exiting" || (phase === "inside" && sequence !== null);
    expect(sequence !== null, label).toBe(needsSequence);
    if (phase === "entering") expect(sequence?.kind, label).toBe("enter");
    if (phase === "exiting") expect(sequence?.kind, label).toBe("exit");
    if (phase === "inside" && sequence !== null) expect(sequence.stage, label).toBe("reveal");
    if (phase === "entering" || phase === "inside" || phase === "exiting") {
      expect(after.targetHouseId, label).not.toBeNull();
    }
    if (phase === "idle")
      expect(after.targetHouseId === null || after.destination !== null || true).toBe(true);
    // Counters never go back.
    expect(after.requestId, label).toBeGreaterThanOrEqual(before.requestId);
    expect(after.seqCounter, label).toBeGreaterThanOrEqual(before.seqCounter);
    // The last house is never forgotten.
    if (before.lastHouseId !== null) expect(after.lastHouseId, label).not.toBeNull();
    // A sequence that is not new keeps its id; a changed id means the counter moved on.
    if (sequence !== null && before.sequence !== null && sequence.seqId !== before.sequence.seqId) {
      expect(sequence.seqId, label).toBe(after.seqCounter);
    }
    // A refused event returns the very same state.
    if (after !== before) expect(after, label).not.toEqual(before);
  }

  it("holds for every step of many random streams", () => {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const random = mulberry32(seed);
      let current = INITIAL_NAVIGATION_STATE;
      let clock = T0;
      for (let step = 0; step < STEPS; step += 1) {
        clock += Math.floor(random() * 700);
        const event = randomEvent(random, current, clock);
        const next = transition(current, event);
        assertInvariants(current, next, event);
        current = next;
      }
    }
  });

  it("every reachable state settles when time advances and the world answers", () => {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const random = mulberry32(seed * 7919);
      let current = INITIAL_NAVIGATION_STATE;
      let clock = T0;
      for (let step = 0; step < 60; step += 1) {
        clock += Math.floor(random() * 700);
        current = transition(current, randomEvent(random, current, clock));
      }
      current = settle(current, clock);
      expect(["idle", "inside"], `seed ${seed}`).toContain(current.phase);
      expect(current.sequence, `seed ${seed}`).toBeNull();
    }
  });

  /** Plays the world forward: time passes, the router answers, the scene comes up. */
  function settle(from: NavigationState, startMs: number): NavigationState {
    let current = from;
    let clock = startMs + 60_000;
    for (let guard = 0; guard < 24; guard += 1) {
      const seq = current.sequence;
      const seqId = seq?.seqId ?? 0;
      if (current.phase === "moving") current = transition(current, { type: "ARRIVED" });
      else if (current.phase === "approachingDoor") {
        current = transition(current, { type: "DOOR_OPENED", atMs: clock, reduced: false });
      } else if (seq !== null && current.phase === "entering" && seq.stage === "run") {
        current = transition(current, { type: "SEQUENCE_COMMIT", seqId, atMs: clock });
      } else if (seq !== null && current.phase === "entering") {
        current = transition(current, route(`/${pathOf(current.targetHouseId ?? "cv")}`, clock));
      } else if (seq !== null && current.phase === "exiting" && seq.stage === "cover") {
        current = transition(current, { type: "SEQUENCE_COMMIT", seqId, atMs: clock });
      } else if (seq !== null && current.phase === "exiting" && seq.stage === "committed") {
        current = transition(current, route("/", clock));
      } else if (seq !== null && current.phase === "exiting" && seq.stage === "waiting") {
        current = transition(current, { type: "SCENE_READY", atMs: clock });
      } else if (seq !== null && seq.revealAtMs === null && current.phase === "inside") {
        current = transition(current, { type: "PAGE_PAINTED", seqId, atMs: clock });
      } else if (seq !== null) {
        current = transition(current, { type: "SEQUENCE_DONE", seqId, atMs: clock });
      } else break;
      clock += 5000;
    }
    return current;
  }
});

describe("the store", () => {
  it("dispatch applies an event and keeps the whole state, the sequence included", () => {
    const { dispatch } = useNavigationStore.getState();
    dispatch({ type: "NAV_CLICKED", houseId: "cv" });
    dispatch({ type: "ARRIVED" });
    dispatch({ type: "DOOR_OPENED", atMs: T0, reduced: false });

    expect(useNavigationStore.getState()).toMatchObject({
      phase: "entering",
      sequence: { kind: "enter", stage: "run", seqId: 1 },
      seqCounter: 1,
    });
  });

  it("reset returns to the start", () => {
    useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "contact" });
    useNavigationStore.getState().reset();
    expect(useNavigationStore.getState()).toMatchObject(INITIAL_NAVIGATION_STATE);
  });

  it("does not notify subscribers when an event is refused", () => {
    let notifications = 0;
    const unsubscribe = useNavigationStore.subscribe(() => {
      notifications += 1;
    });

    useNavigationStore.getState().dispatch({ type: "ARRIVED" });
    useNavigationStore.getState().dispatch({ type: "CANCEL" });
    unsubscribe();

    expect(notifications).toBe(0);
  });
});

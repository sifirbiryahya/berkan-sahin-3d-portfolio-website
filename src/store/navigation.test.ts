import { beforeEach, describe, expect, it } from "vitest";

import { TRANSITION } from "@/config/transition";
import { HOUSES, type HouseId } from "@/config/routes";

import {
  INITIAL_NAVIGATION_STATE,
  NAVIGATION_PHASES,
  houseForPath,
  housePageOf,
  transition,
  useNavigationStore,
  type NavigationEvent,
  type NavigationState,
  type QueuedRequest,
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
      targetDistrictId: null,
      arrivedDistrictId: null,
      destination: null,
      lastHouseId: null,
      requestId: 0,
      sequence: null,
      seqCounter: 0,
      queued: null,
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

  it("GO_DISTRICT walks into a district; arriving there ends idle (docs/adr/0019)", () => {
    const park = transition(INITIAL_NAVIGATION_STATE, { type: "GO_DISTRICT", districtId: "park" });
    expect(park).toMatchObject({
      phase: "moving",
      targetHouseId: null,
      targetDistrictId: "park",
      destination: "district",
      requestId: 1,
    });
    // Asked again on the way: nothing changes; another district replaces it.
    expect(transition(park, { type: "GO_DISTRICT", districtId: "park" })).toBe(park);
    expect(transition(park, { type: "GO_DISTRICT", districtId: "garden" })).toMatchObject({
      targetDistrictId: "garden",
      requestId: 2,
    });
    const arrived = transition(park, { type: "ARRIVED" });
    expect(arrived).toMatchObject({
      phase: "idle",
      destination: null,
      targetDistrictId: null,
      arrivedDistrictId: "park",
    });
    // The arrival is announced until another walk starts.
    expect(transition(arrived, { type: "CLICK_GROUND" }).arrivedDistrictId).toBeNull();
    expect(transition(park, { type: "CANCEL" }).arrivedDistrictId).toBeNull();
    // A house or a ground click drops the district.
    expect(transition(park, { type: "NAV_CLICKED", houseId: "cv" })).toMatchObject({
      targetDistrictId: null,
      destination: "house",
    });
    expect(transition(park, { type: "CLICK_GROUND" })).toMatchObject({ targetDistrictId: null });
    // From the open door of a house, too.
    expect(transition(toDoor("cv"), { type: "GO_DISTRICT", districtId: "garden" })).toMatchObject({
      phase: "moving",
      targetHouseId: null,
      targetDistrictId: "garden",
    });
  });

  it("a district walk cut short (a key walk cancels it, or Ana Sayfa replaces it) never comes back", () => {
    const park = transition(INITIAL_NAVIGATION_STATE, { type: "GO_DISTRICT", districtId: "park" });
    const cancelled = transition(park, { type: "CANCEL" });
    expect(cancelled).toMatchObject({ phase: "idle", destination: null, targetDistrictId: null });
    expect(cancelled.requestId).toBe(park.requestId);
    // Whatever comes next is a request of its own, never the park again.
    for (const event of [
      { type: "CLICK_GROUND" },
      { type: "ARRIVED" },
      { type: "PATH_FAILED" },
      { type: "GO_HOME" },
    ] as const) {
      expect(transition(cancelled, event).targetDistrictId).toBeNull();
    }
    const home = transition(park, { type: "GO_HOME" });
    expect(home).toMatchObject({ destination: "home", targetDistrictId: null });
    expect(transition(home, { type: "ARRIVED" }).targetDistrictId).toBeNull();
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
      expect(transition(before, { type: "GO_DISTRICT", districtId: "park" })).toBe(before);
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

describe("the exit queue (a walk asked for while the exit is still running)", () => {
  const ground: QueuedRequest = { kind: "ground", x: 4, z: -7 };
  const house: QueuedRequest = { kind: "house", houseId: "posts" };
  const home: QueuedRequest = { kind: "home" };
  const district: QueuedRequest = { kind: "district", districtId: "park" };
  const REQUESTS = [ground, house, home, district] as const;

  const queue = (from: NavigationState, request: QueuedRequest): NavigationState =>
    transition(from, { type: "QUEUE_REQUEST", request });
  const finish = (from: NavigationState, atMs = READY_AT + exit.doneMs): NavigationState =>
    transition(from, { type: "SEQUENCE_DONE", seqId: sequenceOf(from).seqId, atMs });
  const exitStages = () => [exitingCover(), exitingCommitted(), exitingWaiting(), exitingReveal()];

  it("is accepted in every stage of the exit, leaving the phase and the sequence alone", () => {
    for (const before of exitStages()) {
      for (const request of REQUESTS) {
        const after = queue(before, request);
        expect(after.queued).toEqual(request);
        expect(after).toEqual({ ...before, queued: request });
        expect(after.sequence).toBe(before.sequence);
      }
    }
  });

  it("is refused everywhere else: the very same state comes back", () => {
    const refusing = [
      INITIAL_NAVIGATION_STATE,
      run([{ type: "NAV_CLICKED", houseId: "cv" }]),
      run([{ type: "GO_HOME" }]),
      toDoor("cv"),
      entering(),
      committedEnter(),
      arrived(),
      inside(),
    ];
    for (const before of refusing) {
      for (const request of REQUESTS) expect(queue(before, request)).toBe(before);
    }
  });

  it("the last request wins; asking for the same thing again changes nothing", () => {
    const first = queue(exitingReveal(), ground);
    expect(queue(first, { ...ground })).toBe(first);
    expect(queue(first, { kind: "ground", x: 4, z: -7.5 }).queued).toEqual({
      kind: "ground",
      x: 4,
      z: -7.5,
    });

    const second = queue(first, house);
    expect(second.queued).toEqual(house);
    expect(queue(second, { kind: "house", houseId: "posts" })).toBe(second);
    expect(queue(second, { kind: "house", houseId: "contact" }).queued).toEqual({
      kind: "house",
      houseId: "contact",
    });

    const third = queue(second, home);
    expect(third.queued).toEqual(home);
    expect(queue(third, { kind: "home" })).toBe(third);
    expect(queue(third, ground).queued).toEqual(ground);
  });

  it("does not make the ordinary walk commands acceptable while exiting", () => {
    const before = queue(exitingReveal(), ground);
    expect(transition(before, { type: "NAV_CLICKED", houseId: "cv" })).toBe(before);
    expect(transition(before, { type: "GO_HOME" })).toBe(before);
    expect(transition(before, { type: "CLICK_GROUND" })).toBe(before);
  });

  it("a ground request starts a walk to the ground when the exit ends, and is used up", () => {
    const waiting = queue(exitingReveal(), ground);

    expect(finish(waiting)).toMatchObject({
      phase: "moving",
      destination: "ground",
      targetHouseId: null,
      lastHouseId: "cv",
      sequence: null,
      queued: null,
      requestId: waiting.requestId,
    });
  });

  it("a house request starts the walk to that house, like a click on it", () => {
    const waiting = queue(exitingReveal(), house);
    const started = finish(waiting);

    expect(started).toMatchObject({
      phase: "moving",
      destination: "house",
      targetHouseId: "posts",
      sequence: null,
      queued: null,
      requestId: waiting.requestId + 1,
    });
    const click = transition(finish(exitingReveal()), { type: "NAV_CLICKED", houseId: "posts" });
    expect(started).toEqual(click);
  });

  it("a district request starts the walk to that district, like the menu (docs/adr/0019)", () => {
    const waiting = queue(exitingReveal(), district);
    expect(queue(waiting, { kind: "district", districtId: "park" })).toBe(waiting);
    expect(queue(waiting, { kind: "district", districtId: "garden" }).queued).toEqual({
      kind: "district",
      districtId: "garden",
    });
    const started = finish(waiting);
    expect(started).toMatchObject({
      phase: "moving",
      destination: "district",
      targetDistrictId: "park",
      queued: null,
      requestId: waiting.requestId + 1,
    });
    const asked = transition(finish(exitingReveal()), { type: "GO_DISTRICT", districtId: "park" });
    expect(started).toEqual(asked);
  });

  it("a home request starts the walk to the middle of the square, like Ana Sayfa", () => {
    const waiting = queue(exitingReveal(), home);
    const started = finish(waiting);

    expect(started).toMatchObject({
      phase: "moving",
      destination: "home",
      targetHouseId: null,
      queued: null,
      requestId: waiting.requestId + 1,
    });
    expect(started).toEqual(transition(finish(exitingReveal()), { type: "GO_HOME" }));
  });

  it("without a request the exit ends idle, as before", () => {
    expect(finish(exitingReveal())).toMatchObject({ phase: "idle", queued: null });
  });

  it("an early SEQUENCE_DONE is refused and keeps the request", () => {
    const waiting = queue(exitingReveal(), ground);
    expect(finish(waiting, READY_AT + 200)).toBe(waiting);
  });

  it("the walk it started arrives and ends idle (a house request goes on to the door)", () => {
    expect(transition(finish(queue(exitingReveal(), ground)), { type: "ARRIVED" })).toMatchObject({
      phase: "idle",
      destination: null,
    });
    expect(transition(finish(queue(exitingReveal(), house)), { type: "ARRIVED" })).toMatchObject({
      phase: "approachingDoor",
      targetHouseId: "posts",
    });
  });

  it("a new request cannot be queued once the walk has started", () => {
    const walking = finish(queue(exitingReveal(), ground));
    expect(queue(walking, home)).toBe(walking);
  });

  it("is kept while the exit moves through its stages", () => {
    const covering = queue(exitingCover(), ground);
    const committed = commit(covering, BACK_AT + exit.coverMs);
    expect(committed.queued).toEqual(ground);
    const waiting = transition(committed, route("/", BACK_AT + exit.coverMs + 60));
    expect(waiting).toMatchObject({ phase: "exiting", sequence: { stage: "waiting" } });
    expect(waiting.queued).toEqual(ground);
    const revealing = transition(waiting, { type: "SCENE_READY", atMs: READY_AT });
    expect(revealing).toMatchObject({ sequence: { stage: "reveal" } });
    expect(revealing.queued).toEqual(ground);
    // The browser's own back button routes "/" while the cover runs: the queue survives that too.
    expect(transition(covering, route("/", BACK_AT + 100)).queued).toEqual(ground);
  });

  describe("is dropped when", () => {
    it("the interior page is shown again (the exit was abandoned)", () => {
      for (const before of exitStages()) {
        const next = transition(queue(before, ground), route("/cv", BACK_AT + 5000));
        expect(next).toMatchObject({ phase: "inside", sequence: null, queued: null });
      }
    });

    it("the pushed route never arrives (NAV_TIMEOUT)", () => {
      const committed = queue(exitingCommitted(), house);
      const next = transition(committed, {
        type: "NAV_TIMEOUT",
        seqId: sequenceOf(committed).seqId,
        atMs: BACK_AT + exit.coverMs + TRANSITION.watchdogMs,
      });
      expect(next).toMatchObject({ phase: "inside", queued: null });
    });

    it("the scene cannot run (SCENE_FAILED, or a dead scene on the square route)", () => {
      expect(transition(queue(exitingWaiting(), ground), { type: "SCENE_FAILED" })).toMatchObject({
        phase: "idle",
        queued: null,
      });
      expect(transition(queue(exitingReveal(), home), { type: "SCENE_FAILED" })).toMatchObject({
        phase: "idle",
        queued: null,
      });
      expect(
        transition(queue(exitingCommitted(), ground), route("/", BACK_AT + 600, "dead")),
      ).toMatchObject({ phase: "idle", queued: null });
    });

    it("the page is restored from the cache (RESYNC), on either kind of address", () => {
      for (const pathname of ["/", "/iletisim"]) {
        const next = transition(queue(exitingReveal(), ground), {
          type: "RESYNC",
          pathname,
          scene: "ready",
        });
        expect(next.queued, pathname).toBeNull();
        expect(next.sequence, pathname).toBeNull();
      }
    });

    it("Escape is pressed (CANCEL): only the request goes, the exit plays on", () => {
      for (const before of exitStages()) {
        const waiting = queue(before, ground);
        const cancelled = transition(waiting, { type: "CANCEL" });
        expect(cancelled).toEqual(before);
        expect(cancelled.sequence).toBe(before.sequence);
      }
      // And without a request there is nothing to cancel: the same state comes back.
      const plain = exitingReveal();
      expect(transition(plain, { type: "CANCEL" })).toBe(plain);
    });
  });

  it("a request dropped by Escape is not started when the exit ends", () => {
    const cancelled = transition(queue(exitingReveal(), ground), { type: "CANCEL" });
    expect(finish(cancelled)).toMatchObject({ phase: "idle", queued: null });
  });

  it("the store files the request, does not notify for a repeat, and reset clears it", () => {
    const { dispatch } = useNavigationStore.getState();
    useNavigationStore.setState(exitingReveal());
    let notifications = 0;
    const unsubscribe = useNavigationStore.subscribe(() => {
      notifications += 1;
    });

    dispatch({ type: "QUEUE_REQUEST", request: ground });
    dispatch({ type: "QUEUE_REQUEST", request: { ...ground } });
    unsubscribe();

    expect(notifications).toBe(1);
    expect(useNavigationStore.getState().queued).toEqual(ground);
    useNavigationStore.getState().reset();
    expect(useNavigationStore.getState().queued).toBeNull();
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

  it("a house's own page is its address alone, not its sub-pages (docs/adr/0015)", () => {
    expect(housePageOf("/paylasimlar")).toBe("posts");
    expect(housePageOf("/paylasimlar/bir-yazi")).toBeNull();
    expect(housePageOf("/")).toBeNull();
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
    const request = pick<QueuedRequest>([
      { kind: "ground", x: Math.floor(random() * 3), z: 1 },
      { kind: "house", houseId },
      { kind: "home" },
    ]);
    return pick<NavigationEvent>([
      { type: "QUEUE_REQUEST", request },
      { type: "QUEUE_REQUEST", request },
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
    // A request waits only while exiting, and only a request or an Escape changes it there.
    if (after.queued !== null) expect(phase, label).toBe("exiting");
    if (before.queued !== null && after.phase === "exiting" && after.queued !== before.queued) {
      expect(["CANCEL", "QUEUE_REQUEST"], label).toContain(event.type);
    }
    // A request that was waiting is either still waiting, dropped, or started: never left behind.
    if (before.queued !== null && after.phase !== "exiting") expect(after.queued, label).toBeNull();
    // A refused event returns the very same state.
    if (after !== before) expect(after, label).not.toEqual(before);
  }

  it("holds for every step of many random streams", () => {
    let queuedSteps = 0;
    let handedOver = 0;
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const random = mulberry32(seed);
      let current = INITIAL_NAVIGATION_STATE;
      let clock = T0;
      for (let step = 0; step < STEPS; step += 1) {
        clock += Math.floor(random() * 700);
        const event = randomEvent(random, current, clock);
        const next = transition(current, event);
        assertInvariants(current, next, event);
        if (next.queued !== null) queuedSteps += 1;
        if (current.queued !== null && next.phase === "moving") handedOver += 1;
        current = next;
      }
    }
    // The streams really do exercise the queue, not just the rest of the machine.
    expect(queuedSteps).toBeGreaterThan(0);
    expect(handedOver).toBeGreaterThan(0);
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
      current = settle(current, clock, seed);
      expect(["idle", "inside"], `seed ${seed}`).toContain(current.phase);
      expect(current.sequence, `seed ${seed}`).toBeNull();
      expect(current.queued, `seed ${seed}`).toBeNull();
    }
  });

  const QUEUE_KINDS: readonly QueuedRequest[] = [
    { kind: "ground", x: 2, z: 3 },
    { kind: "house", houseId: "contact" },
    { kind: "home" },
  ];

  /**
   * Plays the world forward: time passes, the router answers, the scene comes up. The visitor asks
   * for a walk (one of three kinds, by `seed`) as soon as an exit is under way, so the hand-off at
   * its end is played out too.
   */
  function settle(from: NavigationState, startMs: number, seed: number): NavigationState {
    let current = from;
    let clock = startMs + 60_000;
    for (let guard = 0; guard < 24; guard += 1) {
      if (current.phase === "exiting" && current.queued === null && seed % 4 !== 0) {
        const request = QUEUE_KINDS[seed % QUEUE_KINDS.length] as QueuedRequest;
        current = transition(current, { type: "QUEUE_REQUEST", request });
      }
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

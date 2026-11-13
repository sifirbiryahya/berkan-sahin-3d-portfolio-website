import { create } from "zustand";

import type { DistrictId } from "@/config/districts";
import { HOUSES, ROUTES, type HouseId } from "@/config/routes";

import {
  commitDueMs,
  doneDueMs,
  isDue,
  type SequenceKind,
  type SequenceStage,
  type TimedSequence,
} from "./sequence";
import { TRANSITION } from "@/config/transition";

import type { SceneLife } from "./scene";

/**
 * Where the visitor is in the 3D square <-> house flow (docs/adr/0003, 0009, 0010). The machine is
 * the pure function `transition`; the store only holds its state and applies events. An event that
 * does not fit the current state is refused: the very same state object comes back, so callers never
 * have to check the phase first and subscribers are not told.
 *
 * The six phases are what the rest of the app reads. The door transition adds a `sequence` to
 * entering, exiting and the interior's reveal; it records when each stage began, and the timeline
 * (`sequence.ts`) turns that into light, camera and character. Timed events carry the sequence id
 * and the time they were raised, and are accepted only when they are due.
 *
 * Per-frame data (character position, speed, path) never lives here: it changes 60 times a second
 * and stays in refs inside src/three.
 */
export const NAVIGATION_PHASES = [
  "idle",
  "moving",
  "approachingDoor",
  "entering",
  "inside",
  "exiting",
] as const;

export type NavigationPhase = (typeof NAVIGATION_PHASES)[number];

/**
 * What the current walk is for. The input plans ground walks itself; the bridge plans the others
 * (a house, the middle of the square, a district's arrival point: docs/adr/0019).
 */
export type NavigationDestination = "house" | "home" | "ground" | "district";

export interface Sequence extends TimedSequence {
  seqId: number;
}

/**
 * A walk the visitor asked for while the exit sequence was still running (docs/adr/0010): kept until
 * the sequence ends, then carried out as if it had just been asked for. The ground point is the raw
 * click; the bridge snaps it to a walkable place when the walk starts.
 */
export type QueuedRequest =
  | { kind: "ground"; x: number; z: number }
  | { kind: "house"; houseId: HouseId }
  | { kind: "home" }
  | { kind: "district"; districtId: DistrictId };

export interface NavigationState {
  phase: NavigationPhase;
  /** The house being walked to, entered or left; null while idle or walking to the ground. */
  targetHouseId: HouseId | null;
  /** The district being walked to (docs/adr/0019); null otherwise. */
  targetDistrictId: DistrictId | null;
  /**
   * The district the last walk arrived in (or the character was placed in), for the status
   * message; null once any other walk starts.
   */
  arrivedDistrictId: DistrictId | null;
  destination: NavigationDestination | null;
  /** The house the visitor was last at the door of or inside: where the square starts again. */
  lastHouseId: HouseId | null;
  /** Counts walk requests the 3D side has to plan (a house or home); it plans when this changes. */
  requestId: number;
  /** The running door transition (see the module comment); null otherwise. */
  sequence: Sequence | null;
  /** Counts sequences started; ids never repeat, so a stale timer cannot hit a newer sequence. */
  seqCounter: number;
  /**
   * The one walk request waiting for the exit to end (the last one asked for wins); null otherwise.
   * Never set outside `exiting`: every way out of that phase either applies it or drops it.
   */
  queued: QueuedRequest | null;
}

export type NavigationEvent =
  /** A house was chosen: its 3D body, its label or its entry in the bar. */
  | { type: "NAV_CLICKED"; houseId: HouseId }
  /** "Ana Sayfa" in the bar: walk to the middle of the square. */
  | { type: "GO_HOME" }
  /** "Go to the district" (the menu or a district's label): walk into it (docs/adr/0019). */
  | { type: "GO_DISTRICT"; districtId: DistrictId }
  /** The ground was clicked or tapped (already planned by the input). */
  | { type: "CLICK_GROUND" }
  /** A walk was asked for while the exit is still running: it starts when the exit ends. */
  | { type: "QUEUE_REQUEST"; request: QueuedRequest }
  /** The character reached the end of its path. */
  | { type: "ARRIVED" }
  /** No route to the requested place. */
  | { type: "PATH_FAILED" }
  /** Stop the walk, or close the door again, before the sequence has started. */
  | { type: "CANCEL" }
  /** The door of the target house is open: the entry sequence starts now. */
  | { type: "DOOR_OPENED"; atMs: number; reduced: boolean }
  /** The route is to be pushed (entry: the light is opaque; exit: it covers the interior). */
  | { type: "SEQUENCE_COMMIT"; seqId: number; atMs: number }
  /** The reveal is over: the light lifted (entry) or the character is out (exit). */
  /** The interior page has painted for the first time: the light may start to lift. */
  | { type: "PAGE_PAINTED"; seqId: number; atMs: number }
  | { type: "SEQUENCE_DONE"; seqId: number; atMs: number }
  /** A pushed route did not arrive in time. */
  | { type: "NAV_TIMEOUT"; seqId: number; atMs: number }
  | { type: "ROUTE_CHANGED"; pathname: string; scene: SceneLife; atMs: number; reduced: boolean }
  /** "Meydana Dön" on an interior page. */
  | { type: "BACK"; atMs: number; reduced: boolean }
  /** The scene is rendering again after the exit pushed "/". */
  | { type: "SCENE_READY"; atMs: number }
  /** The scene cannot run (failed, unsupported, context lost for good). */
  | { type: "SCENE_FAILED" }
  /** The page came back from the browser's back/forward cache: take the address as the truth. */
  | { type: "RESYNC"; pathname: string; scene: SceneLife };

export const INITIAL_NAVIGATION_STATE: NavigationState = {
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
};

/** The house a pathname belongs to ("/cv", "/paylasimlar/bir-yazi"), or null. */
export function houseForPath(pathname: string): HouseId | null {
  const house = HOUSES.find(
    (candidate) => pathname === candidate.href || pathname.startsWith(`${candidate.href}/`),
  );
  return house?.id ?? null;
}

/**
 * The house whose own page a pathname is ("/paylasimlar" but not "/paylasimlar/bir-yazi"), or null.
 * A walkable room belongs to that page only: a post opened from the posts room is its own page
 * (docs/adr/0015).
 */
export function housePageOf(pathname: string): HouseId | null {
  return HOUSES.find((candidate) => pathname === candidate.href)?.id ?? null;
}

/** Phases in which the visitor is on the square and may still choose another place. */
export function canWalk(phase: NavigationPhase): boolean {
  return phase === "idle" || phase === "moving" || phase === "approachingDoor";
}

function newSequence(
  state: NavigationState,
  kind: SequenceKind,
  stage: SequenceStage,
  atMs: number,
  reduced: boolean,
  committed: boolean,
): Sequence {
  return {
    seqId: state.seqCounter + 1,
    kind,
    stage,
    reduced,
    startedAtMs: atMs,
    committedAtMs: committed ? atMs : null,
    revealAtMs: null,
  };
}

/** The visitor is on an interior page and no sequence is running. */
function toInside(state: NavigationState, houseId: HouseId): NavigationState {
  return {
    ...state,
    phase: "inside",
    targetHouseId: houseId,
    targetDistrictId: null,
    destination: null,
    lastHouseId: houseId,
    sequence: null,
    queued: null,
  };
}

/** The visitor is on the square and nothing is running (a queued request, if any, is dropped). */
function toIdle(state: NavigationState): NavigationState {
  return {
    ...state,
    phase: "idle",
    targetHouseId: null,
    targetDistrictId: null,
    destination: null,
    sequence: null,
    queued: null,
  };
}

function sameRequest(a: QueuedRequest | null, b: QueuedRequest): boolean {
  if (a === null || a.kind !== b.kind) return false;
  if (a.kind === "ground" && b.kind === "ground") return a.x === b.x && a.z === b.z;
  if (a.kind === "house" && b.kind === "house") return a.houseId === b.houseId;
  if (a.kind === "district" && b.kind === "district") return a.districtId === b.districtId;
  return true;
}

/** The exit is over: the queued request starts exactly as if it had been asked for just now. */
function endExit(state: NavigationState): NavigationState {
  const { queued } = state;
  const idle = toIdle(state);
  if (queued === null) return idle;
  switch (queued.kind) {
    case "ground":
      return { ...idle, phase: "moving", destination: "ground" };
    case "house":
      return transition(idle, { type: "NAV_CLICKED", houseId: queued.houseId });
    case "home":
      return transition(idle, { type: "GO_HOME" });
    case "district":
      return transition(idle, { type: "GO_DISTRICT", districtId: queued.districtId });
  }
}

/** The route is "/" but the scene is not rendering yet: the exit waits for it, behind the light. */
function toWaiting(state: NavigationState, atMs: number, reduced: boolean): NavigationState {
  const houseId = state.targetHouseId;
  if (houseId === null) return toIdle(state);
  const sequence = state.sequence;
  if (state.phase === "exiting" && sequence !== null) {
    return {
      ...state,
      sequence: { ...sequence, stage: "waiting", committedAtMs: sequence.committedAtMs ?? atMs },
    };
  }
  // Not started by us (the browser's back button, or a push that the back button pre-empted).
  const started = newSequence(state, "exit", "waiting", atMs, reduced, true);
  return {
    ...state,
    phase: "exiting",
    destination: null,
    sequence: started,
    seqCounter: started.seqId,
  };
}

function onRouteChanged(
  state: NavigationState,
  event: Extract<NavigationEvent, { type: "ROUTE_CHANGED" }>,
): NavigationState {
  const { pathname, scene, atMs, reduced } = event;
  const houseId = houseForPath(pathname);
  const sequence = state.sequence;

  if (houseId !== null) {
    // The page we pushed has arrived: the interior reveals itself under the light.
    if (
      state.phase === "entering" &&
      sequence?.stage === "committed" &&
      houseId === state.targetHouseId
    ) {
      return {
        ...state,
        phase: "inside",
        lastHouseId: houseId,
        destination: null,
        // `revealAtMs: null`: the light stays until the page reports its first paint (PAGE_PAINTED).
        sequence: { ...sequence, stage: "reveal", revealAtMs: null },
      };
    }
    // The same page again while it is still revealing: nothing new.
    if (state.phase === "inside" && sequence !== null && houseId === state.targetHouseId)
      return state;
    // Another interior page while the light is still lifting (a link inside the page was followed):
    // the light carries on, uninterrupted, over the new page.
    if (state.phase === "inside" && sequence !== null) {
      return { ...state, targetHouseId: houseId, lastHouseId: houseId };
    }
    // Anything else (forward button, a history jump, a direct visit) is plainly "inside".
    if (state.phase === "inside" && sequence === null && houseId === state.targetHouseId)
      return state;
    return toInside(state, houseId);
  }

  if (pathname !== ROUTES.square) return state;

  // On the square again.
  if (state.phase === "idle" || state.phase === "moving" || state.phase === "approachingDoor")
    return state;
  if (state.phase === "entering" && sequence?.stage !== "committed") return state;
  if (state.phase === "exiting" && (sequence?.stage === "waiting" || sequence?.stage === "reveal"))
    return state;
  if (scene === "dead") return toIdle(state);
  return toWaiting(state, atMs, reduced);
}

/** The state machine. Pure: the same inputs always give the same state, nothing is mutated. */
export function transition(state: NavigationState, event: NavigationEvent): NavigationState {
  const { sequence } = state;
  switch (event.type) {
    case "NAV_CLICKED":
      if (!canWalk(state.phase)) return state;
      if (
        (state.phase === "moving" || state.phase === "approachingDoor") &&
        state.destination === "house" &&
        state.targetHouseId === event.houseId
      ) {
        return state;
      }
      return {
        ...state,
        phase: "moving",
        targetHouseId: event.houseId,
        targetDistrictId: null,
        arrivedDistrictId: null,
        destination: "house",
        requestId: state.requestId + 1,
      };
    case "GO_HOME":
      return canWalk(state.phase)
        ? {
            ...state,
            phase: "moving",
            targetHouseId: null,
            targetDistrictId: null,
            arrivedDistrictId: null,
            destination: "home",
            requestId: state.requestId + 1,
          }
        : state;
    case "GO_DISTRICT":
      if (!canWalk(state.phase)) return state;
      // Asked again on the way there: nothing changes.
      if (
        state.phase === "moving" &&
        state.destination === "district" &&
        state.targetDistrictId === event.districtId
      ) {
        return state;
      }
      return {
        ...state,
        phase: "moving",
        targetHouseId: null,
        targetDistrictId: event.districtId,
        arrivedDistrictId: null,
        destination: "district",
        requestId: state.requestId + 1,
      };
    case "CLICK_GROUND":
      if (!canWalk(state.phase)) return state;
      // Another click on the ground while already walking there changes nothing here.
      if (state.phase === "moving" && state.destination === "ground") return state;
      return {
        ...state,
        phase: "moving",
        targetHouseId: null,
        targetDistrictId: null,
        arrivedDistrictId: null,
        destination: "ground",
      };
    case "QUEUE_REQUEST":
      // Only the exit tail takes a request on hold; the phase, the sequence and the camera are untouched.
      if (state.phase !== "exiting" || sameRequest(state.queued, event.request)) return state;
      return { ...state, queued: event.request };
    case "ARRIVED":
      if (state.phase !== "moving") return state;
      if (state.destination === "house" && state.targetHouseId !== null) {
        return { ...state, phase: "approachingDoor" };
      }
      return { ...toIdle(state), arrivedDistrictId: state.targetDistrictId };
    case "PATH_FAILED":
      return state.phase === "moving" ? toIdle(state) : state;
    case "CANCEL":
      if (state.phase === "moving" || state.phase === "approachingDoor") return toIdle(state);
      // Escape while exiting only drops the waiting request; the exit itself plays to the end.
      return state.phase === "exiting" && state.queued !== null
        ? { ...state, queued: null }
        : state;
    case "DOOR_OPENED": {
      if (state.phase !== "approachingDoor" || state.targetHouseId === null) return state;
      const started = newSequence(state, "enter", "run", event.atMs, event.reduced, false);
      return {
        ...state,
        phase: "entering",
        lastHouseId: state.targetHouseId,
        sequence: started,
        seqCounter: started.seqId,
      };
    }
    case "SEQUENCE_COMMIT": {
      if (sequence === null || sequence.seqId !== event.seqId) return state;
      const stageOk =
        (sequence.kind === "enter" && sequence.stage === "run" && state.phase === "entering") ||
        (sequence.kind === "exit" && sequence.stage === "cover" && state.phase === "exiting");
      if (!stageOk || !isDue(sequence.startedAtMs, commitDueMs(sequence), event.atMs)) return state;
      return { ...state, sequence: { ...sequence, stage: "committed", committedAtMs: event.atMs } };
    }
    case "PAGE_PAINTED": {
      if (
        sequence === null ||
        sequence.seqId !== event.seqId ||
        sequence.kind !== "enter" ||
        sequence.stage !== "reveal" ||
        sequence.revealAtMs !== null
      ) {
        return state;
      }
      return { ...state, sequence: { ...sequence, revealAtMs: event.atMs } };
    }
    case "SEQUENCE_DONE": {
      if (sequence === null || sequence.seqId !== event.seqId || sequence.stage !== "reveal") {
        return state;
      }
      if (sequence.revealAtMs === null) return state;
      if (!isDue(sequence.revealAtMs, doneDueMs(sequence), event.atMs)) return state;
      if (state.phase === "inside") return { ...state, sequence: null };
      return state.phase === "exiting" ? endExit(state) : state;
    }
    case "NAV_TIMEOUT": {
      if (sequence === null || sequence.seqId !== event.seqId || sequence.stage !== "committed") {
        return state;
      }
      const from = sequence.committedAtMs ?? sequence.startedAtMs;
      if (!isDue(from, TRANSITION.watchdogMs, event.atMs)) return state;
      if (state.phase === "entering") return toIdle(state);
      return state.phase === "exiting" && state.targetHouseId !== null
        ? toInside(state, state.targetHouseId)
        : state;
    }
    case "ROUTE_CHANGED":
      return onRouteChanged(state, event);
    case "BACK": {
      if (state.phase !== "inside" || sequence !== null || state.targetHouseId === null)
        return state;
      const started = newSequence(state, "exit", "cover", event.atMs, event.reduced, false);
      return { ...state, phase: "exiting", sequence: started, seqCounter: started.seqId };
    }
    case "SCENE_READY":
      if (state.phase !== "exiting" || sequence?.stage !== "waiting") return state;
      return { ...state, sequence: { ...sequence, stage: "reveal", revealAtMs: event.atMs } };
    case "SCENE_FAILED":
      return state.phase === "exiting" &&
        (sequence?.stage === "waiting" || sequence?.stage === "reveal")
        ? toIdle(state)
        : state;
    case "RESYNC": {
      const houseId = houseForPath(event.pathname);
      if (houseId !== null) {
        return state.phase === "inside" &&
          state.sequence === null &&
          state.targetHouseId === houseId
          ? state
          : toInside(state, houseId);
      }
      if (event.pathname !== ROUTES.square) return state;
      return state.phase === "idle" && state.sequence === null && state.targetHouseId === null
        ? state
        : toIdle(state);
    }
  }
}

/**
 * The machine's own fields out of the whole store (which also holds the actions). Listing them
 * here is checked by the compiler: a field added to `NavigationState` and forgotten is an error.
 */
function stateOf(all: NavigationState): NavigationState {
  return {
    phase: all.phase,
    targetHouseId: all.targetHouseId,
    targetDistrictId: all.targetDistrictId,
    arrivedDistrictId: all.arrivedDistrictId,
    destination: all.destination,
    lastHouseId: all.lastHouseId,
    requestId: all.requestId,
    sequence: all.sequence,
    seqCounter: all.seqCounter,
    queued: all.queued,
  };
}

export interface NavigationActions {
  dispatch: (event: NavigationEvent) => void;
  reset: () => void;
}

export const useNavigationStore = create<NavigationState & NavigationActions>()((set, get) => ({
  ...INITIAL_NAVIGATION_STATE,
  dispatch: (event) => {
    const current = stateOf(get());
    const next = transition(current, event);
    if (next !== current) set(next);
  },
  reset: () => set(INITIAL_NAVIGATION_STATE),
}));

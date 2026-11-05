import { create } from "zustand";

import { HOUSES, ROUTES, type HouseId } from "@/config/routes";

/**
 * Where the visitor is in the 3D square <-> house flow (docs/adr/0003, 0009). The machine is the
 * pure function `transition`; the store only holds its state and applies events. Events that do not
 * fit the current phase are ignored (the same state object comes back), so callers never have to
 * check the phase first.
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

/** What the current walk is for. The input plans ground walks itself; the bridge plans the others. */
export type NavigationDestination = "house" | "home" | "ground";

export interface NavigationState {
  phase: NavigationPhase;
  /** The house being walked to, entered or left; null while idle or walking to the ground. */
  targetHouseId: HouseId | null;
  destination: NavigationDestination | null;
  /** The house the visitor was last at the door of or inside: where the square starts again. */
  lastHouseId: HouseId | null;
  /** Counts walk requests the 3D side has to plan (a house or home); it plans when this changes. */
  requestId: number;
}

export type NavigationEvent =
  /** A house was chosen: its 3D body, its label or its entry in the bar. */
  | { type: "NAV_CLICKED"; houseId: HouseId }
  /** "Ana Sayfa" in the bar: walk to the middle of the square. */
  | { type: "GO_HOME" }
  /** The ground was clicked or tapped (already planned by the input). */
  | { type: "CLICK_GROUND" }
  /** The character reached the end of its path. */
  | { type: "ARRIVED" }
  /** No route to the requested place. */
  | { type: "PATH_FAILED" }
  /** The door of the target house is open. */
  | { type: "DOOR_OPENED" }
  /** Stop the walk, back out of the door or out of the entering overlay. */
  | { type: "CANCEL" }
  | { type: "ROUTE_CHANGED"; pathname: string }
  /** Leave an interior page towards the square. */
  | { type: "BACK" };

export const INITIAL_NAVIGATION_STATE: NavigationState = {
  phase: "idle",
  targetHouseId: null,
  destination: null,
  lastHouseId: null,
  requestId: 0,
};

/** The house a pathname belongs to ("/cv", "/paylasimlar/bir-yazi"), or null. */
export function houseForPath(pathname: string): HouseId | null {
  const house = HOUSES.find(
    (candidate) => pathname === candidate.href || pathname.startsWith(`${candidate.href}/`),
  );
  return house?.id ?? null;
}

/** Phases in which the visitor is on the square and may still choose another place. */
export function canWalk(phase: NavigationPhase): boolean {
  return phase === "idle" || phase === "moving" || phase === "approachingDoor";
}

function onRouteChanged(state: NavigationState, pathname: string): NavigationState {
  const houseId = houseForPath(pathname);
  if (houseId !== null) {
    return {
      ...state,
      phase: "inside",
      targetHouseId: houseId,
      destination: null,
      lastHouseId: houseId,
    };
  }
  if (pathname === ROUTES.square && (state.phase === "inside" || state.phase === "exiting")) {
    return { ...state, phase: "idle", targetHouseId: null, destination: null };
  }
  return state;
}

/** The state machine. Pure: the same inputs always give the same state, nothing is mutated. */
export function transition(state: NavigationState, event: NavigationEvent): NavigationState {
  switch (event.type) {
    case "NAV_CLICKED":
      return canWalk(state.phase)
        ? {
            ...state,
            phase: "moving",
            targetHouseId: event.houseId,
            destination: "house",
            requestId: state.requestId + 1,
          }
        : state;
    case "GO_HOME":
      return canWalk(state.phase)
        ? {
            ...state,
            phase: "moving",
            targetHouseId: null,
            destination: "home",
            requestId: state.requestId + 1,
          }
        : state;
    case "CLICK_GROUND":
      return canWalk(state.phase)
        ? { ...state, phase: "moving", targetHouseId: null, destination: "ground" }
        : state;
    case "ARRIVED":
      if (state.phase !== "moving") return state;
      return state.destination === "house" && state.targetHouseId !== null
        ? { ...state, phase: "approachingDoor" }
        : { ...state, phase: "idle", targetHouseId: null, destination: null };
    case "PATH_FAILED":
      return state.phase === "moving"
        ? { ...state, phase: "idle", targetHouseId: null, destination: null }
        : state;
    case "DOOR_OPENED":
      return state.phase === "approachingDoor"
        ? { ...state, phase: "entering", lastHouseId: state.targetHouseId }
        : state;
    case "CANCEL":
      return state.phase === "moving" ||
        state.phase === "approachingDoor" ||
        state.phase === "entering"
        ? { ...state, phase: "idle", targetHouseId: null, destination: null }
        : state;
    case "ROUTE_CHANGED":
      return onRouteChanged(state, event.pathname);
    case "BACK":
      return state.phase === "inside" ? { ...state, phase: "exiting" } : state;
  }
}

export interface NavigationActions {
  dispatch: (event: NavigationEvent) => void;
  reset: () => void;
}

export const useNavigationStore = create<NavigationState & NavigationActions>()((set, get) => ({
  ...INITIAL_NAVIGATION_STATE,
  dispatch: (event) => {
    const { phase, targetHouseId, destination, lastHouseId, requestId } = get();
    const current: NavigationState = { phase, targetHouseId, destination, lastHouseId, requestId };
    const next = transition(current, event);
    if (next !== current) set(next);
  },
  reset: () => set(INITIAL_NAVIGATION_STATE),
}));

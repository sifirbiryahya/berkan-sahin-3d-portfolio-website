import { create } from "zustand";

import type { RoomZoneId } from "@/config/interiorRooms";
import type { HouseId } from "@/config/routes";

/**
 * A house interior the visitor walks in (docs/adr/0013). The navigation machine (`navigation.ts`)
 * still decides where the visitor is: this one only says how the interior page they are on is shown,
 * as the page it always was ("page") or as the room with the character in it ("room"), and what is
 * going on in that room. Like the navigation machine it is a pure function (`transitionRoom`) and a
 * store that applies events; an event that does not fit the state is refused (the same object comes
 * back).
 *
 * Per-frame data (where the character is) never lives here; the 3D side reports the few things the
 * page has to know: the room is drawn, the character walks, it stands in a zone.
 */
export type RoomView = "page" | "room";

/** What the room is doing, for the toolbar and the announcements. Derived by `roomMode`. */
export type RoomMode = "loading" | "exploring" | "walking" | "atZone" | "leaving";

/**
 * Where a toolbar button (or a click on the projection) can send the character: a zone, the place
 * the projection is read from, or back to the middle of the room.
 */
export type RoomWalkTarget = RoomZoneId | "screen" | "spawn";

/** A walk the page asks the 3D side for (a toolbar button): planned when `id` changes. */
export interface RoomWalkRequest {
  id: number;
  target: RoomWalkTarget;
}

/**
 * Where the feed on the wall of the posts room is (docs/adr/0015), as the 3D side reports it: the
 * selected post (its place in the feed, its slug and title) and how many there are.
 */
export interface RoomFeed {
  index: number;
  count: number;
  slug: string;
  title: string;
}

/** A step through the feed the page asks the 3D side for (a toolbar button): applied when `id` changes. */
export interface RoomFeedRequest {
  id: number;
  delta: number;
}

/** A post the visitor chose on the wall: the page opens it when `id` changes. */
export interface RoomOpenRequest {
  id: number;
  slug: string;
}

export interface RoomState {
  view: RoomView;
  /** The house whose room is shown; null in the page view. */
  houseId: HouseId | null;
  /** The room has really been drawn (it is behind the door transition's light until then). */
  ready: boolean;
  walking: boolean;
  /** The zone the character stands in. */
  zone: RoomZoneId | null;
  /** The way out was taken: nothing else is accepted until the room is closed. */
  leaving: boolean;
  request: RoomWalkRequest | null;
  /** Counts walk, feed and open requests; ids never repeat. */
  requestCounter: number;
  /** The feed on the wall; null in a room without one (or before it has been laid out). */
  feed: RoomFeed | null;
  feedRequest: RoomFeedRequest | null;
  openRequest: RoomOpenRequest | null;
  /** The room's dialog (the contact form) is open over it. */
  panelOpen: boolean;
}

export type RoomEvent =
  /** The visitor came in through the door, or asked to walk the room of the page they are on. */
  | { type: "ROOM_OPENED"; houseId: HouseId }
  /** The room has rendered. */
  | { type: "ROOM_READY" }
  /** Back to the page: the visitor asked for it, left the house, or the room could not be shown. */
  | { type: "ROOM_CLOSED" }
  /** A toolbar button: walk to the screen, to the way out, or back into the room. */
  | { type: "WALK_REQUESTED"; target: RoomWalkTarget }
  | { type: "WALK_STARTED" }
  | { type: "WALK_ENDED" }
  | { type: "ZONE_CHANGED"; zone: RoomZoneId | null }
  /** The visitor leaves through the way out (the navigation machine runs the exit). */
  | { type: "EXIT_STARTED" }
  /** The exit did not happen after all (the navigation machine refused it). */
  | { type: "EXIT_ABORTED" }
  /** The 3D side laid the feed out or selected another post (null: no feed). */
  | { type: "FEED_CHANGED"; feed: RoomFeed | null }
  /** A toolbar button: the previous (-1) or the next (+1) post. */
  | { type: "FEED_STEP_REQUESTED"; delta: number }
  /** A post on the wall was clicked or tapped. */
  | { type: "POST_OPEN_REQUESTED"; slug: string }
  /** The room's dialog was opened or closed. */
  | { type: "PANEL_OPENED" }
  | { type: "PANEL_CLOSED" };

export const INITIAL_ROOM_STATE: RoomState = {
  view: "page",
  houseId: null,
  ready: false,
  walking: false,
  zone: null,
  leaving: false,
  request: null,
  requestCounter: 0,
  feed: null,
  feedRequest: null,
  openRequest: null,
  panelOpen: false,
};

/** The visitor can act in the room: it is shown, drawn, and not being left. */
export function roomAcceptsInput(state: Pick<RoomState, "view" | "ready" | "leaving">): boolean {
  return state.view === "room" && state.ready && !state.leaving;
}

const canAct = roomAcceptsInput;

/** The state machine. Pure: the same inputs always give the same state, nothing is mutated. */
export function transitionRoom(state: RoomState, event: RoomEvent): RoomState {
  switch (event.type) {
    case "ROOM_OPENED":
      if (state.view === "room" && state.houseId === event.houseId) return state;
      return {
        ...INITIAL_ROOM_STATE,
        requestCounter: state.requestCounter,
        view: "room",
        houseId: event.houseId,
      };
    case "ROOM_READY":
      return state.view === "room" && !state.ready ? { ...state, ready: true } : state;
    case "ROOM_CLOSED":
      return state.view === "page"
        ? state
        : { ...INITIAL_ROOM_STATE, requestCounter: state.requestCounter };
    case "WALK_REQUESTED": {
      if (!canAct(state) || state.panelOpen) return state;
      const id = state.requestCounter + 1;
      return { ...state, request: { id, target: event.target }, requestCounter: id };
    }
    case "WALK_STARTED":
      return state.view === "room" && !state.walking ? { ...state, walking: true } : state;
    case "WALK_ENDED":
      return state.walking ? { ...state, walking: false } : state;
    case "ZONE_CHANGED":
      return state.view === "room" && state.zone !== event.zone
        ? { ...state, zone: event.zone }
        : state;
    case "EXIT_STARTED":
      return canAct(state) && !state.panelOpen ? { ...state, leaving: true, request: null } : state;
    case "EXIT_ABORTED":
      return state.leaving ? { ...state, leaving: false } : state;
    case "FEED_CHANGED":
      if (state.view !== "room" || sameFeed(state.feed, event.feed)) return state;
      return { ...state, feed: event.feed };
    case "FEED_STEP_REQUESTED": {
      if (!canAct(state) || state.feed === null || state.panelOpen) return state;
      const id = state.requestCounter + 1;
      return { ...state, feedRequest: { id, delta: event.delta }, requestCounter: id };
    }
    case "POST_OPEN_REQUESTED": {
      if (!canAct(state) || state.panelOpen) return state;
      const id = state.requestCounter + 1;
      return { ...state, openRequest: { id, slug: event.slug }, requestCounter: id };
    }
    case "PANEL_OPENED":
      return canAct(state) && !state.panelOpen ? { ...state, panelOpen: true } : state;
    case "PANEL_CLOSED":
      return state.panelOpen ? { ...state, panelOpen: false } : state;
  }
}

function sameFeed(a: RoomFeed | null, b: RoomFeed | null): boolean {
  if (a === null || b === null) return a === b;
  return a.index === b.index && a.count === b.count && a.slug === b.slug && a.title === b.title;
}

/** What the room is doing right now, or null in the page view. */
export function roomMode(state: RoomState): RoomMode | null {
  if (state.view !== "room") return null;
  if (!state.ready) return "loading";
  if (state.leaving) return "leaving";
  if (state.walking) return "walking";
  return state.zone === null ? "exploring" : "atZone";
}

/**
 * The machine's own fields out of the whole store (which also holds the actions). Listing them
 * here is checked by the compiler: a field added to `RoomState` and forgotten is an error.
 */
function stateOf(all: RoomState): RoomState {
  return {
    view: all.view,
    houseId: all.houseId,
    ready: all.ready,
    walking: all.walking,
    zone: all.zone,
    leaving: all.leaving,
    request: all.request,
    requestCounter: all.requestCounter,
    feed: all.feed,
    feedRequest: all.feedRequest,
    openRequest: all.openRequest,
    panelOpen: all.panelOpen,
  };
}

/** The part of the canvas the page's menu covers, in CSS pixels (the room is centred in the rest). */
export interface RoomInsets {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const NO_ROOM_INSETS: RoomInsets = { left: 0, top: 0, right: 0, bottom: 0 };

export interface RoomActions {
  dispatch: (event: RoomEvent) => void;
  /** Measured by the page; not part of the machine (it changes with the window, not with events). */
  setInsets: (insets: RoomInsets) => void;
  reset: () => void;
}

export const useRoomStore = create<RoomState & { insets: RoomInsets } & RoomActions>()(
  (set, get) => ({
    ...INITIAL_ROOM_STATE,
    insets: NO_ROOM_INSETS,
    dispatch: (event) => {
      const current = stateOf(get());
      const next = transitionRoom(current, event);
      if (next !== current) set(next);
    },
    setInsets: (insets) => {
      const now = get().insets;
      if (
        now.left === insets.left &&
        now.top === insets.top &&
        now.right === insets.right &&
        now.bottom === insets.bottom
      ) {
        return;
      }
      set({ insets });
    },
    reset: () => set({ ...INITIAL_ROOM_STATE, insets: NO_ROOM_INSETS }),
  }),
);

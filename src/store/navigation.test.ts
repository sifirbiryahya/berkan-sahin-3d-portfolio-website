import { beforeEach, describe, expect, it } from "vitest";

import {
  INITIAL_NAVIGATION_STATE,
  NAVIGATION_PHASES,
  transition,
  useNavigationStore,
  type NavigationEvent,
  type NavigationState,
} from "./navigation";

function state(overrides: Partial<NavigationState>): NavigationState {
  return { ...INITIAL_NAVIGATION_STATE, ...overrides };
}

/** Folds events into a state, the way the store does. */
function run(events: readonly NavigationEvent[], from = INITIAL_NAVIGATION_STATE): NavigationState {
  return events.reduce(transition, from);
}

beforeEach(() => {
  useNavigationStore.getState().reset();
});

describe("navigation phases", () => {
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

  it("starts idle with no target, no last house and no request", () => {
    expect(INITIAL_NAVIGATION_STATE).toEqual({
      phase: "idle",
      targetHouseId: null,
      destination: null,
      lastHouseId: null,
      requestId: 0,
    });
  });
});

describe("walking to a house", () => {
  it("NAV_CLICKED from idle starts a walk to that house and files a request", () => {
    const next = transition(INITIAL_NAVIGATION_STATE, { type: "NAV_CLICKED", houseId: "cv" });

    expect(next).toMatchObject({
      phase: "moving",
      targetHouseId: "cv",
      destination: "house",
      requestId: 1,
    });
  });

  it("walks idle -> moving -> approachingDoor -> entering and remembers the house", () => {
    const events: NavigationEvent[] = [
      { type: "NAV_CLICKED", houseId: "about" },
      { type: "ARRIVED" },
    ];
    const atDoor = run(events);
    expect(atDoor).toMatchObject({ phase: "approachingDoor", targetHouseId: "about" });

    const entering = transition(atDoor, { type: "DOOR_OPENED" });
    expect(entering).toMatchObject({
      phase: "entering",
      targetHouseId: "about",
      lastHouseId: "about",
    });
  });

  it("a new NAV_CLICKED while walking redirects to the new house and files a new request", () => {
    const next = run([
      { type: "NAV_CLICKED", houseId: "cv" },
      { type: "NAV_CLICKED", houseId: "posts" },
    ]);

    expect(next).toMatchObject({ phase: "moving", targetHouseId: "posts", requestId: 2 });
  });

  it("a NAV_CLICKED at an open door walks to the other house (the door closes behind)", () => {
    const atDoor = run([{ type: "NAV_CLICKED", houseId: "cv" }, { type: "ARRIVED" }]);
    const next = transition(atDoor, { type: "NAV_CLICKED", houseId: "contact" });

    expect(next).toMatchObject({ phase: "moving", targetHouseId: "contact" });
  });

  it("ignores NAV_CLICKED while entering, inside and exiting", () => {
    for (const phase of ["entering", "inside", "exiting"] as const) {
      const before = state({ phase, targetHouseId: "cv" });
      expect(transition(before, { type: "NAV_CLICKED", houseId: "posts" })).toBe(before);
    }
  });
});

describe("walking home and to the ground", () => {
  it("GO_HOME walks to the square's centre and ends idle on arrival", () => {
    const walking = transition(INITIAL_NAVIGATION_STATE, { type: "GO_HOME" });
    expect(walking).toMatchObject({
      phase: "moving",
      targetHouseId: null,
      destination: "home",
      requestId: 1,
    });

    expect(transition(walking, { type: "ARRIVED" })).toMatchObject({
      phase: "idle",
      destination: null,
    });
  });

  it("CLICK_GROUND walks without a house and files no request (the input plans it itself)", () => {
    const next = transition(INITIAL_NAVIGATION_STATE, { type: "CLICK_GROUND" });

    expect(next).toMatchObject({
      phase: "moving",
      targetHouseId: null,
      destination: "ground",
      requestId: 0,
    });
  });

  it("CLICK_GROUND while heading for a house drops that house", () => {
    const next = run([
      { type: "NAV_CLICKED", houseId: "cv" },
      { type: "CLICK_GROUND" },
      { type: "ARRIVED" },
    ]);

    expect(next).toMatchObject({ phase: "idle", targetHouseId: null });
  });

  it("CLICK_GROUND at an open door walks away from it", () => {
    const atDoor = run([{ type: "NAV_CLICKED", houseId: "cv" }, { type: "ARRIVED" }]);

    expect(transition(atDoor, { type: "CLICK_GROUND" })).toMatchObject({
      phase: "moving",
      targetHouseId: null,
    });
  });

  it("ignores CLICK_GROUND and GO_HOME while entering, inside and exiting", () => {
    for (const phase of ["entering", "inside", "exiting"] as const) {
      const before = state({ phase, targetHouseId: "cv" });
      expect(transition(before, { type: "CLICK_GROUND" })).toBe(before);
      expect(transition(before, { type: "GO_HOME" })).toBe(before);
    }
  });

  it("PATH_FAILED ends a walk that has no route", () => {
    const next = run([{ type: "NAV_CLICKED", houseId: "cv" }, { type: "PATH_FAILED" }]);

    expect(next).toMatchObject({ phase: "idle", targetHouseId: null, destination: null });
  });
});

describe("events that do not fit the phase are ignored", () => {
  it("ARRIVED only counts while moving", () => {
    for (const phase of ["idle", "approachingDoor", "entering", "inside", "exiting"] as const) {
      const before = state({ phase });
      expect(transition(before, { type: "ARRIVED" })).toBe(before);
    }
  });

  it("DOOR_OPENED only counts at the door", () => {
    for (const phase of ["idle", "moving", "entering", "inside", "exiting"] as const) {
      const before = state({ phase });
      expect(transition(before, { type: "DOOR_OPENED" })).toBe(before);
    }
  });

  it("PATH_FAILED only counts while moving", () => {
    const before = state({ phase: "entering", targetHouseId: "cv" });
    expect(transition(before, { type: "PATH_FAILED" })).toBe(before);
  });

  it("CANCEL only counts on the square while walking, at the door and in the overlay", () => {
    for (const phase of ["idle", "inside", "exiting"] as const) {
      const before = state({ phase });
      expect(transition(before, { type: "CANCEL" })).toBe(before);
    }
  });
});

describe("cancelling", () => {
  it("CANCEL while walking stops the walk and forgets the target", () => {
    const walking = run([{ type: "NAV_CLICKED", houseId: "cv" }]);

    expect(transition(walking, { type: "CANCEL" })).toMatchObject({
      phase: "idle",
      targetHouseId: null,
      destination: null,
    });
  });

  it("CANCEL at the door or in the overlay returns to idle but keeps the last house", () => {
    const entering = run([
      { type: "NAV_CLICKED", houseId: "posts" },
      { type: "ARRIVED" },
      { type: "DOOR_OPENED" },
    ]);

    expect(transition(entering, { type: "CANCEL" })).toMatchObject({
      phase: "idle",
      targetHouseId: null,
      lastHouseId: "posts",
    });

    const atDoor = run([{ type: "NAV_CLICKED", houseId: "cv" }, { type: "ARRIVED" }]);
    expect(transition(atDoor, { type: "CANCEL" })).toMatchObject({ phase: "idle" });
  });
});

describe("route changes", () => {
  it("entering a house route means inside, and remembers the house", () => {
    const entering = run([
      { type: "NAV_CLICKED", houseId: "cv" },
      { type: "ARRIVED" },
      { type: "DOOR_OPENED" },
    ]);

    expect(transition(entering, { type: "ROUTE_CHANGED", pathname: "/cv" })).toMatchObject({
      phase: "inside",
      targetHouseId: "cv",
      lastHouseId: "cv",
    });
  });

  it("a direct visit to an interior page is inside that house (including sub-pages)", () => {
    expect(
      transition(INITIAL_NAVIGATION_STATE, { type: "ROUTE_CHANGED", pathname: "/hakkimda" }),
    ).toMatchObject({ phase: "inside", targetHouseId: "about", lastHouseId: "about" });

    expect(
      transition(INITIAL_NAVIGATION_STATE, {
        type: "ROUTE_CHANGED",
        pathname: "/paylasimlar/bir-yazi",
      }),
    ).toMatchObject({ phase: "inside", targetHouseId: "posts" });
  });

  it("moving between interior pages keeps the phase and follows the house", () => {
    const next = run([
      { type: "ROUTE_CHANGED", pathname: "/cv" },
      { type: "ROUTE_CHANGED", pathname: "/iletisim" },
    ]);

    expect(next).toMatchObject({
      phase: "inside",
      targetHouseId: "contact",
      lastHouseId: "contact",
    });
  });

  it("a path that merely starts with a house route's letters is not that house", () => {
    const before = INITIAL_NAVIGATION_STATE;
    expect(transition(before, { type: "ROUTE_CHANGED", pathname: "/cvx" })).toBe(before);
  });

  it("coming back to the square from inside or exiting is idle at the last house's door", () => {
    for (const phase of ["inside", "exiting"] as const) {
      const before = state({ phase, targetHouseId: "cv", lastHouseId: "cv" });
      expect(transition(before, { type: "ROUTE_CHANGED", pathname: "/" })).toMatchObject({
        phase: "idle",
        targetHouseId: null,
        destination: null,
        lastHouseId: "cv",
      });
    }
  });

  it("the square route changes nothing while the character is on the square", () => {
    for (const phase of ["idle", "moving", "approachingDoor", "entering"] as const) {
      const before = state({ phase, targetHouseId: "cv" });
      expect(transition(before, { type: "ROUTE_CHANGED", pathname: "/" })).toBe(before);
    }
  });

  it("unknown routes change nothing", () => {
    const before = state({ phase: "inside", targetHouseId: "cv" });
    expect(transition(before, { type: "ROUTE_CHANGED", pathname: "/baska" })).toBe(before);
  });

  it("BACK from an interior page starts the way out", () => {
    const inside = state({ phase: "inside", targetHouseId: "cv", lastHouseId: "cv" });

    expect(transition(inside, { type: "BACK" })).toMatchObject({
      phase: "exiting",
      targetHouseId: "cv",
    });
  });

  it("BACK is ignored outside an interior page", () => {
    for (const phase of ["idle", "moving", "approachingDoor", "entering", "exiting"] as const) {
      const before = state({ phase });
      expect(transition(before, { type: "BACK" })).toBe(before);
    }
  });
});

describe("the store", () => {
  it("dispatch applies an event and reset returns to the start", () => {
    useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "contact" });
    expect(useNavigationStore.getState()).toMatchObject({
      phase: "moving",
      targetHouseId: "contact",
    });

    useNavigationStore.getState().reset();
    expect(useNavigationStore.getState()).toMatchObject(INITIAL_NAVIGATION_STATE);
  });

  it("does not notify subscribers when an event is ignored", () => {
    let notifications = 0;
    const unsubscribe = useNavigationStore.subscribe(() => {
      notifications += 1;
    });

    useNavigationStore.getState().dispatch({ type: "ARRIVED" });
    unsubscribe();

    expect(notifications).toBe(0);
  });
});

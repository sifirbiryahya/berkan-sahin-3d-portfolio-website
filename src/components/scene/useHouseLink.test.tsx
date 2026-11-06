import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TRANSITION } from "@/config/transition";
import { useInteractionStore } from "@/store/interaction";
import { useNavigationStore, type NavigationEvent } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { useHouseLink, type WalkTarget } from "./useHouseLink";

function Link({ target }: { target: WalkTarget }) {
  const { handlers } = useHouseLink(target);
  return (
    <a href="#x" data-testid="link" onClick={handlers.onClick}>
      link
    </a>
  );
}

function resetStores() {
  useNavigationStore.getState().reset();
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetStores);
afterEach(resetStores);

const BACK_AT = 10_000;
const READY_AT = BACK_AT + 1000;

/** The exit has begun (the veil is lifting): the stage in which the character cannot walk yet. */
function exitRevealing(): void {
  const events: NavigationEvent[] = [
    { type: "ROUTE_CHANGED", pathname: "/cv", scene: "ready", atMs: BACK_AT - 1, reduced: false },
    { type: "BACK", atMs: BACK_AT, reduced: false },
    { type: "SEQUENCE_COMMIT", seqId: 1, atMs: BACK_AT + TRANSITION.exit.coverMs },
    {
      type: "ROUTE_CHANGED",
      pathname: "/",
      scene: "ready",
      atMs: BACK_AT + TRANSITION.exit.coverMs + 10,
      reduced: false,
    },
    { type: "SCENE_READY", atMs: READY_AT },
  ];
  act(() => {
    for (const event of events) useNavigationStore.getState().dispatch(event);
  });
  expect(useNavigationStore.getState()).toMatchObject({
    phase: "exiting",
    sequence: { stage: "reveal" },
  });
}

describe("useHouseLink while the exit is running", () => {
  beforeEach(() => {
    act(() => useSceneStore.getState().setStatus("ready"));
  });

  it("queues a house for later and keeps the browser from following the link", () => {
    exitRevealing();
    render(<Link target="posts" />);

    const notPrevented = fireEvent.click(screen.getByTestId("link"));

    expect(notPrevented).toBe(false);
    const state = useNavigationStore.getState();
    expect(state.queued).toEqual({ kind: "house", houseId: "posts" });
    // Nothing else moved: the exit plays on, no walk was filed.
    expect(state).toMatchObject({ phase: "exiting", requestId: 0, sequence: { stage: "reveal" } });
    expect(useInteractionStore.getState().hintDismissed).toBe(true);
  });

  it("queues Ana Sayfa as 'home', and the last click wins", () => {
    exitRevealing();
    const { rerender } = render(<Link target="home" />);
    fireEvent.click(screen.getByTestId("link"));
    expect(useNavigationStore.getState().queued).toEqual({ kind: "home" });

    rerender(<Link target="contact" />);
    fireEvent.click(screen.getByTestId("link"));
    expect(useNavigationStore.getState().queued).toEqual({ kind: "house", houseId: "contact" });
  });

  it("leaves a link with a modifier key to the browser", () => {
    exitRevealing();
    render(<Link target="cv" />);
    const link = screen.getByTestId("link");
    // jsdom cannot navigate: swallow the default so the log stays clean.
    link.addEventListener("click", (event) => event.preventDefault());

    fireEvent.click(link, { ctrlKey: true });

    expect(useNavigationStore.getState().queued).toBeNull();
  });
});

describe("useHouseLink while entering", () => {
  it("still swallows the click: nothing is queued", () => {
    act(() => {
      useSceneStore.getState().setStatus("ready");
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "NAV_CLICKED", houseId: "cv" });
      dispatch({ type: "ARRIVED" });
      dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });
    });
    render(<Link target="posts" />);

    const notPrevented = fireEvent.click(screen.getByTestId("link"));

    expect(notPrevented).toBe(false);
    expect(useNavigationStore.getState()).toMatchObject({ phase: "entering", queued: null });
  });
});

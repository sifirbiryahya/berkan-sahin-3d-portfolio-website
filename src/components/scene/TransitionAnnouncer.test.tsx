import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { TransitionAnnouncer } from "./TransitionAnnouncer";

function resetAll() {
  useNavigationStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetAll);
afterEach(resetAll);

function enterCv() {
  const { dispatch } = useNavigationStore.getState();
  dispatch({ type: "NAV_CLICKED", houseId: "cv" });
  dispatch({ type: "ARRIVED" });
  dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });
}

describe("TransitionAnnouncer", () => {
  it("is a permanent polite live region, empty at rest, and not a role=status", () => {
    render(<TransitionAnnouncer />);
    const region = screen.getByTestId("transition-announcer");

    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toBeEmptyDOMElement();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says what the transition is doing, in the same element, as the machine moves", () => {
    render(<TransitionAnnouncer />);
    const region = screen.getByTestId("transition-announcer");

    act(enterCv);
    expect(region).toHaveTextContent("CV: Eve giriliyor");

    act(() => {
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "SEQUENCE_COMMIT", seqId: 1, atMs: 2000 });
      dispatch({
        type: "ROUTE_CHANGED",
        pathname: "/cv",
        scene: "ready",
        atMs: 2100,
        reduced: false,
      });
    });
    expect(region).toHaveTextContent("Sayfa açıldı");

    act(() => {
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "PAGE_PAINTED", seqId: 1, atMs: 2200 });
      dispatch({ type: "SEQUENCE_DONE", seqId: 1, atMs: 9000 });
      dispatch({ type: "BACK", atMs: 9100, reduced: false });
    });
    expect(region).toHaveTextContent("Meydana dönülüyor");

    // The loading screen speaks for the wait; the square is announced once it is revealed.
    act(() => {
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "SEQUENCE_COMMIT", seqId: 2, atMs: 9600 });
      dispatch({
        type: "ROUTE_CHANGED",
        pathname: "/",
        scene: "pending",
        atMs: 9700,
        reduced: false,
      });
    });
    expect(region).toBeEmptyDOMElement();
    act(() => useNavigationStore.getState().dispatch({ type: "SCENE_READY", atMs: 10_000 }));
    expect(region).toHaveTextContent("Meydandasınız");
  });
});

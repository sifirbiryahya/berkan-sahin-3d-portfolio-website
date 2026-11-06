import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useInteractionStore } from "@/store/interaction";
import { getLabelFrame, hideLabels, publishLabelFrame } from "@/store/labelScreen";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { HouseLabels } from "./HouseLabels";

function resetAll() {
  useNavigationStore.getState().reset();
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
  hideLabels();
}

/** A label by house. Hidden ones have no accessible name yet, so they are found by their marker. */
function label(id: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-house-label="${id}"]`);
  if (!element) throw new Error(`no label for ${id}`);
  return element;
}

beforeEach(() => {
  resetAll();
  // jsdom has no layout: give the page a width (the plaques measure 0 wide there).
  Object.defineProperty(document.documentElement, "clientWidth", {
    value: 1000,
    configurable: true,
  });
});
afterEach(resetAll);

describe("HouseLabels", () => {
  it("is absent without a running scene (the bar is the way in)", () => {
    render(<HouseLabels />);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("is a labelled navigation with a real link per house", () => {
    useSceneStore.getState().setStatus("ready");
    render(<HouseLabels />);

    const links = screen.getAllByRole("link", { hidden: true });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/hakkimda",
      "/cv",
      "/paylasimlar",
      "/iletisim",
    ]);
    expect(screen.getByRole("navigation", { name: "Meydandaki evler" })).toBeInTheDocument();
    for (const link of links) {
      expect(link.getAttribute("aria-label")?.startsWith(link.textContent ?? "")).toBe(true);
    }
  });

  it("starts hidden, then follows the placements the scene publishes", () => {
    useSceneStore.getState().setStatus("ready");
    render(<HouseLabels />);
    const cv = label("cv");
    expect(cv.style.visibility).toBe("hidden");

    act(() => {
      const placement = getLabelFrame().cv;
      placement.x = 320;
      placement.y = 140;
      placement.visible = true;
      publishLabelFrame();
    });

    expect(cv.style.visibility).toBe("visible");
    expect(cv.style.transform).toContain("translate3d(320px, 140px, 0)");

    act(() => {
      getLabelFrame().cv.visible = false;
      publishLabelFrame();
    });
    expect(cv.style.visibility).toBe("hidden");
  });

  it("walks the character to the house on a plain click", () => {
    useSceneStore.getState().setStatus("ready");
    render(<HouseLabels />);

    const notPrevented = fireEvent.click(label("about"));

    expect(notPrevented).toBe(false);
    expect(useNavigationStore.getState()).toMatchObject({
      phase: "moving",
      targetHouseId: "about",
    });
  });

  it("lights up with the house: hover and focus on the label, and the other way round", () => {
    useSceneStore.getState().setStatus("ready");
    render(<HouseLabels />);
    const posts = label("posts");

    fireEvent.focus(posts);
    expect(useInteractionStore.getState().focusedHouseId).toBe("posts");
    expect(posts).toHaveAttribute("data-highlighted", "true");
    fireEvent.blur(posts);

    act(() => useInteractionStore.getState().setHovered("posts"));
    expect(posts).toHaveAttribute("data-highlighted", "true");
    act(() => useInteractionStore.getState().setHovered(null));
    expect(posts).toHaveAttribute("data-highlighted", "false");
  });

  it("gives way to the door transition while it runs, and returns after it", () => {
    useSceneStore.getState().setStatus("ready");
    render(<HouseLabels />);
    expect(screen.getByRole("navigation", { name: "Meydandaki evler" })).toBeInTheDocument();

    act(() => {
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "NAV_CLICKED", houseId: "cv" });
      dispatch({ type: "ARRIVED" });
      dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });
    });
    expect(screen.queryByRole("navigation", { name: "Meydandaki evler" })).toBeNull();

    act(() => useNavigationStore.getState().reset());
    expect(screen.getByRole("navigation", { name: "Meydandaki evler" })).toBeInTheDocument();
  });

  it("stays away during the exit, also while a walk waits in the queue (the bar takes requests then)", () => {
    useSceneStore.getState().setStatus("ready");
    render(<HouseLabels />);

    act(() => {
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "ROUTE_CHANGED", pathname: "/cv", scene: "ready", atMs: 1, reduced: false });
      dispatch({ type: "BACK", atMs: 2, reduced: false });
      dispatch({ type: "QUEUE_REQUEST", request: { kind: "home" } });
    });

    expect(useNavigationStore.getState()).toMatchObject({
      phase: "exiting",
      queued: { kind: "home" },
    });
    expect(screen.queryByRole("navigation", { name: "Meydandaki evler" })).toBeNull();
  });
});

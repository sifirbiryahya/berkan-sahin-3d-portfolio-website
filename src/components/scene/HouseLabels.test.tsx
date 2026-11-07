import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useInteractionStore } from "@/store/interaction";
import { getLabelFrame, hideLabels, publishLabelFrame } from "@/store/labelScreen";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { HouseLabels, nextLabelIndex } from "./HouseLabels";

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

describe("nextLabelIndex", () => {
  it("moves one step with the arrows, to the ends with Home and End, and stops at the ends", () => {
    expect(nextLabelIndex("ArrowRight", 1, 4)).toBe(2);
    expect(nextLabelIndex("ArrowLeft", 1, 4)).toBe(0);
    expect(nextLabelIndex("ArrowRight", 3, 4)).toBe(3);
    expect(nextLabelIndex("ArrowLeft", 0, 4)).toBe(0);
    expect(nextLabelIndex("Home", 2, 4)).toBe(0);
    expect(nextLabelIndex("End", 1, 4)).toBe(3);
  });

  it("leaves every other key alone", () => {
    expect(nextLabelIndex("Enter", 1, 4)).toBeNull();
    expect(nextLabelIndex("ArrowDown", 1, 4)).toBeNull();
    expect(nextLabelIndex("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("HouseLabels", () => {
  it("is absent without a running scene (the bar is the way in)", () => {
    render(<HouseLabels />);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("is a labelled navigation with a real link per house", () => {
    useSceneStore.getState().setStatus("ready");
    render(<HouseLabels />);

    const links = screen.getAllByRole("link", { hidden: true });
    // West to east, so the Tab order is the order of the picture (and of the arrow keys).
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/cv",
      "/hakkimda",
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

  describe("arrow keys", () => {
    /** West to east: CV (x -15), Hakkimda (0), Paylasimlar (15), Iletisim (16). */
    const WEST_TO_EAST = ["cv", "about", "posts", "contact"];

    function open() {
      useSceneStore.getState().setStatus("ready");
      render(<HouseLabels />);
    }

    it("describes the keys to a screen reader on the region", () => {
      open();
      const region = screen.getByRole("navigation", { name: "Meydandaki evler" });
      const description = document.getElementById(region.getAttribute("aria-describedby") ?? "");
      expect(description).toHaveTextContent("ok tuşlarını");
      expect(description).toHaveTextContent("Enter");
      expect(description).toHaveTextContent("Esc");
      expect(description).toHaveClass("sr-only");
    });

    it("moves the focus east and west with the arrow keys, and to the ends with Home and End", () => {
      open();
      label("cv").focus();

      fireEvent.keyDown(label("cv"), { key: "ArrowRight" });
      expect(label("about")).toHaveFocus();
      fireEvent.keyDown(label("about"), { key: "ArrowRight" });
      expect(label("posts")).toHaveFocus();
      fireEvent.keyDown(label("posts"), { key: "End" });
      expect(label("contact")).toHaveFocus();
      fireEvent.keyDown(label("contact"), { key: "ArrowRight" });
      expect(label("contact")).toHaveFocus();
      fireEvent.keyDown(label("contact"), { key: "ArrowLeft" });
      expect(label("posts")).toHaveFocus();
      fireEvent.keyDown(label("posts"), { key: "Home" });
      expect(label(WEST_TO_EAST[0] ?? "")).toHaveFocus();
    });

    it("lights up the house of the focused plaque, as a Tab would", () => {
      open();
      label("cv").focus();
      fireEvent.keyDown(label("cv"), { key: "ArrowRight" });
      expect(useInteractionStore.getState().focusedHouseId).toBe("about");
    });

    it("keeps the arrow keys of the browser (Alt+Left) and other keys untouched", () => {
      open();
      label("about").focus();
      expect(fireEvent.keyDown(label("about"), { key: "ArrowLeft", altKey: true })).toBe(true);
      expect(label("about")).toHaveFocus();
      expect(fireEvent.keyDown(label("about"), { key: "a" })).toBe(true);
      expect(fireEvent.keyDown(label("about"), { key: "ArrowRight" })).toBe(false);
    });

    it("follows the link on Enter (a click walks the character there)", () => {
      open();
      label("about").focus();
      fireEvent.click(label("about"));
      expect(useNavigationStore.getState()).toMatchObject({
        phase: "moving",
        targetHouseId: "about",
      });
    });
  });

  describe("layout", () => {
    function setBox(
      element: Element,
      box: { left: number; top: number; width: number; height: number },
    ) {
      element.getBoundingClientRect = () =>
        ({
          ...box,
          right: box.left + box.width,
          bottom: box.top + box.height,
          x: box.left,
          y: box.top,
          toJSON: () => ({}),
        }) as DOMRect;
    }

    function publish(positions: Record<string, [number, number]>) {
      act(() => {
        for (const [id, [x, y]] of Object.entries(positions)) {
          const placement = getLabelFrame()[id as "cv"];
          placement.x = x;
          placement.y = y;
          placement.visible = true;
        }
        publishLabelFrame();
      });
    }

    /** Where a plaque went: x, y of its transform. */
    function spot(id: string): { x: number; y: number } {
      const match = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(label(id).style.transform);
      return { x: Number(match?.[1]), y: Number(match?.[2]) };
    }

    it("moves a plaque that would sit on another one", () => {
      useSceneStore.getState().setStatus("ready");
      render(<HouseLabels />);
      for (const id of ["cv", "about"]) {
        Object.defineProperty(label(id), "offsetWidth", { value: 100, configurable: true });
      }
      // Two houses whose anchors coincide: the second plaque must not lie on the first.
      publish({ about: [500, 300], cv: [500, 300], posts: [100, 600], contact: [900, 600] });

      const first = spot("about");
      const second = spot("cv");
      expect(first).toEqual({ x: 500, y: 300 });
      expect(second.x !== first.x || second.y !== first.y).toBe(true);
    });

    it("keeps a plaque off the heading panel and the bar of the page", () => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<main><header><div id="brand"></div></header></main>',
      );
      const brand = document.getElementById("brand");
      if (!brand) throw new Error("no brand panel");
      setBox(brand, { left: 16, top: 16, width: 300, height: 90 });
      try {
        useSceneStore.getState().setStatus("ready");
        render(<HouseLabels />);
        publish({ about: [100, 70], cv: [500, 300], posts: [100, 600], contact: [900, 600] });

        const moved = spot("about");
        // The plaque (zero-sized in jsdom, plus its pointer) is no longer inside the panel.
        const insidePanel =
          moved.x > 16 - 8 && moved.x < 316 + 8 && moved.y > 16 - 8 && moved.y < 106 + 8;
        expect(insidePanel).toBe(false);
      } finally {
        document.querySelector("main")?.remove();
      }
    });

    it("keeps a plaque off the Vazgeç button, which appears only once a walk has started", () => {
      useSceneStore.getState().setStatus("ready");
      render(<HouseLabels />);
      publish({ about: [100, 70], cv: [500, 300], posts: [100, 600], contact: [900, 600] });
      expect(spot("about")).toEqual({ x: 100, y: 70 });

      document.body.insertAdjacentHTML(
        "beforeend",
        '<div data-walk-cancel><div id="cancel"></div></div>',
      );
      try {
        const cancel = document.getElementById("cancel");
        if (!cancel) throw new Error("no cancel button");
        setBox(cancel, { left: 40, top: 40, width: 120, height: 60 });
        // The walk starts: the phase changes and the page is measured again.
        act(() =>
          useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "posts" }),
        );
        publish({ about: [100, 70], cv: [500, 300], posts: [100, 600], contact: [900, 600] });

        const moved = spot("about");
        const insideButton =
          moved.x > 40 - 8 && moved.x < 160 + 8 && moved.y > 40 - 8 && moved.y < 100 + 8;
        expect(insideButton).toBe(false);
      } finally {
        document.querySelector("[data-walk-cancel]")?.remove();
      }
    });
  });
});

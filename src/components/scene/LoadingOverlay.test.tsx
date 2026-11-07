import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOADING_DISPLAY, LOADING_STAGES } from "@/config/scene";
import { PAGE_CONTENT_ID } from "@/config/site";
import { useSceneStore } from "@/store/scene";

import { LoadingOverlay } from "./LoadingOverlay";
import { holdPageInert } from "./pageInert";

// The tests choose the motion preference here instead of through matchMedia and the settings.
const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock("@/lib/useMotionPreference", () => ({ useMotionPreference: () => motion.reduced }));

describe("LoadingOverlay", () => {
  it("announces the title and the stage while loading, in a region that stays mounted", () => {
    render(<LoadingOverlay visible />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Meydan yükleniyor");
    expect(screen.getByTestId("loading-overlay").className).toContain("opacity-100");
  });

  it("tells the stylesheet whether it shows (the page behind it is hidden until JavaScript sets inert)", () => {
    const { rerender } = render(<LoadingOverlay visible />);
    const overlay = screen.getByTestId("loading-overlay");
    expect(overlay).toHaveAttribute("data-loading-overlay");
    expect(overlay).toHaveAttribute("data-shown", "true");

    rerender(<LoadingOverlay visible={false} />);
    expect(screen.getByTestId("loading-overlay")).toHaveAttribute("data-shown", "false");
  });

  it("marks itself as hydrated only once the scripts run (that cancels the CSS give-up timer)", () => {
    expect(renderToString(<LoadingOverlay visible />)).not.toContain("data-js");

    render(<LoadingOverlay visible />);
    expect(screen.getByTestId("loading-overlay")).toHaveAttribute("data-js", "true");
  });

  it("keeps the visual overlay out of the accessibility tree", () => {
    render(<LoadingOverlay visible />);
    expect(screen.getByTestId("loading-overlay")).toHaveAttribute("aria-hidden", "true");
  });

  it("fades out instead of vanishing, and empties the announcement", () => {
    render(<LoadingOverlay visible={false} />);

    // The region stays in the page (a region that appears already filled may not be read out).
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    const overlay = screen.getByTestId("loading-overlay");
    expect(overlay.className).toContain("opacity-0");
    expect(overlay.className).toContain("invisible");
    expect(overlay.className).toContain("pointer-events-none");
    expect(overlay.className).toContain("transition-[opacity,visibility]");
  });
});

describe("LoadingOverlay: the page behind it", () => {
  let page: HTMLElement;

  beforeEach(() => {
    page = document.createElement("div");
    page.id = PAGE_CONTENT_ID;
    page.innerHTML = '<a href="#icerik">İçeriğe geç</a><a href="/cv">CV</a>';
    document.body.append(page);
  });

  afterEach(() => {
    page.remove();
  });

  it("is inert while the scene loads and free again when the overlay goes away", () => {
    const { rerender } = render(<LoadingOverlay visible />);
    expect(page.inert).toBe(true);

    rerender(<LoadingOverlay visible={false} />);
    expect(page.inert).toBe(false);
  });

  it("is free again when the overlay is unmounted while it still shows", () => {
    const { unmount } = render(<LoadingOverlay visible />);
    expect(page.inert).toBe(true);

    unmount();
    expect(page.inert).toBe(false);
  });

  it("stays inert for the door light that is still running when the loading screen goes", () => {
    holdPageInert("transition", true);
    try {
      const { rerender } = render(<LoadingOverlay visible />);
      rerender(<LoadingOverlay visible={false} />);
      expect(page.inert).toBe(true);
    } finally {
      holdPageInert("transition", false);
    }
    expect(page.inert).toBe(false);
  });
});

describe("LoadingOverlay: progress", () => {
  beforeEach(() => {
    motion.reduced = true;
    useSceneStore.getState().reset();
  });

  afterEach(() => {
    motion.reduced = false;
    useSceneStore.getState().reset();
  });

  it("names the running stage inside the announcement region", () => {
    act(() => useSceneStore.getState().setProgress(10));
    render(<LoadingOverlay visible />);
    expect(screen.getByRole("status")).toHaveTextContent(LOADING_STAGES[0].label);
    // The percentage is aria-hidden: a screen reader hears the stage, not every percent step.
    expect(screen.getByText("%10").closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("moves on to the next stage label as the percentage grows", () => {
    act(() => useSceneStore.getState().setProgress(LOADING_STAGES[0].untilPercent));
    render(<LoadingOverlay visible />);
    expect(screen.getByRole("status")).toHaveTextContent(LOADING_STAGES[1].label);
  });

  it("shows the real percentage at once and a resting needle under reduced motion", () => {
    act(() => useSceneStore.getState().setProgress(42));
    render(<LoadingOverlay visible />);
    expect(screen.getByText("%42")).toBeInTheDocument();
    expect(screen.getByTestId("compass-needle").style.transform).toBe("rotate(0deg)");
  });

  it("lets the dial finish after the load is over, but not under reduced motion", () => {
    motion.reduced = false;
    act(() => useSceneStore.getState().setProgress(100));
    const { unmount } = render(<LoadingOverlay visible={false} />);
    // The dial starts at 0 and has not caught up yet: the overlay stays for now.
    expect(screen.getByTestId("loading-overlay").className).toContain("opacity-100");
    unmount();

    motion.reduced = true;
    render(<LoadingOverlay visible={false} />);
    expect(screen.getByTestId("loading-overlay").className).toContain("opacity-0");
  });

  it("does not hold on when the load never reached the end", () => {
    motion.reduced = false;
    act(() => useSceneStore.getState().setProgress(40));
    render(<LoadingOverlay visible={false} />);
    expect(screen.getByTestId("loading-overlay").className).toContain("opacity-0");
  });

  it("shows an ellipsis before the first report", () => {
    render(<LoadingOverlay visible />);
    expect(screen.getByText("…")).toBeInTheDocument();
  });

  it("holds the needle off north at the start while motion is allowed", () => {
    motion.reduced = false;
    render(<LoadingOverlay visible />);
    expect(screen.getByTestId("compass-needle").style.transform).toBe(
      `rotate(${-LOADING_DISPLAY.needleStartOffsetDeg}deg)`,
    );
  });
});

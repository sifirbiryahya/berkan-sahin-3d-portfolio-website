import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOADING_STAGES, SCENE_LOAD_TIMEOUT_MS } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { SceneHost } from "./SceneHost";

let pathname = "/";
let webgl2 = true;

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/lib/webgl", () => ({ canCreateWebGL2: () => webgl2 }));
// The real loader would import the 3D chunk; here it is a marker.
vi.mock("./SceneLoader", () => ({
  SceneLoader: ({ active }: { active: boolean }) => (
    <div data-testid="scene-root" data-active={String(active)} />
  ),
}));

beforeEach(() => {
  pathname = "/";
  webgl2 = true;
  useSceneStore.getState().reset();
});

afterEach(() => {
  useSceneStore.getState().reset();
  window.history.replaceState(null, "", "/");
});

describe("SceneHost", () => {
  it("renders nothing and never loads the scene while the visitor is on an interior page", () => {
    pathname = "/cv";

    render(<SceneHost />);

    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
    expect(useSceneStore.getState().hasEnteredSquare).toBe(false);
    expect(useSceneStore.getState().status).toBe("unloaded");
  });

  it("loads the scene on '/' and shows the loading state until it is ready", () => {
    render(<SceneHost />);

    expect(screen.getByTestId("scene-root")).toHaveAttribute("data-active", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Meydan yükleniyor");

    act(() => useSceneStore.getState().setStatus("ready"));

    // The announcement is emptied (the region stays mounted), and the overlay fades out.
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("keeps the same scene mounted on interior pages, hidden, inert and paused", () => {
    const { rerender } = render(<SceneHost />);
    act(() => useSceneStore.getState().setStatus("ready"));
    const root = screen.getByTestId("scene-root");
    const container = root.parentElement;
    expect(container).not.toHaveAttribute("inert");

    pathname = "/hakkimda";
    rerender(<SceneHost />);

    expect(screen.getByTestId("scene-root")).toBe(root);
    expect(root).toHaveAttribute("data-active", "false");
    expect(container).toHaveAttribute("aria-hidden", "true");
    expect(container).toHaveAttribute("inert");
    // visibility, not display:none, so the canvas keeps its size
    expect(container).toHaveClass("invisible", "pointer-events-none");
    expect(container).not.toHaveClass("hidden");
  });

  it("is hidden from assistive technology even on '/'", () => {
    render(<SceneHost />);

    expect(screen.getByTestId("scene-root").parentElement).toHaveAttribute("aria-hidden", "true");
  });

  it("does not load three when WebGL2 is missing and shows the 2D menu instead", () => {
    webgl2 = false;

    render(<SceneHost />);

    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
    expect(useSceneStore.getState().status).toBe("unsupported");
    expect(
      screen.getByRole("heading", { name: "3D meydan bu tarayıcıda açılamadı" }),
    ).toBeVisible();
    // The links are the always-present SquareMenu of the page, not part of the fallback.
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("explains the 2D fallback when the scene fails, and drops the canvas", () => {
    const { rerender } = render(<SceneHost />);
    expect(screen.getByTestId("scene-root")).toBeInTheDocument();

    act(() => useSceneStore.getState().setStatus("failed"));
    rerender(<SceneHost />);

    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "3D meydan bu tarayıcıda açılamadı" }),
    ).toBeVisible();
  });

  it("shows the fallback only on '/'", () => {
    webgl2 = false;
    pathname = "/cv";

    render(<SceneHost />);

    expect(
      screen.queryByRole("heading", { name: "3D meydan bu tarayıcıda açılamadı" }),
    ).not.toBeInTheDocument();
  });

  it("gives up on a scene that never finishes loading and shows the 2D menu", () => {
    vi.useFakeTimers();
    try {
      render(<SceneHost />);
      expect(screen.getByRole("status")).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(SCENE_LOAD_TIMEOUT_MS));

      expect(useSceneStore.getState().status).toBe("failed");
      expect(
        screen.getByRole("heading", { name: "3D meydan bu tarayıcıda açılamadı" }),
      ).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not start the scene twice when the effect runs twice (StrictMode)", () => {
    render(
      <StrictMode>
        <SceneHost />
      </StrictMode>,
    );

    expect(screen.getAllByTestId("scene-root")).toHaveLength(1);
    expect(useSceneStore.getState().hasEnteredSquare).toBe(true);
  });

  it("starts on the tier the URL asks for and remembers the override", () => {
    window.history.replaceState(null, "", "/?quality=high&fx=off");

    render(<SceneHost />);

    expect(useSceneStore.getState()).toMatchObject({
      quality: "high",
      qualityOverride: "high",
      fxOff: true,
    });
  });

  it("ignores an invalid override and uses the device default", () => {
    window.history.replaceState(null, "", "/?quality=ultra&fx=maybe");

    render(<SceneHost />);

    expect(useSceneStore.getState()).toMatchObject({
      quality: "medium",
      qualityOverride: null,
      fxOff: false,
    });
  });

  it("shows the loading stage that follows the progress", () => {
    render(<SceneHost />);

    act(() => useSceneStore.getState().setProgress(42));

    expect(screen.getByRole("status")).toHaveTextContent(LOADING_STAGES[0].label);
  });
});

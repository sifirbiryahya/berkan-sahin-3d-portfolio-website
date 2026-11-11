import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOADING_STAGES, SCENE_LOAD_TIMEOUT_MS } from "@/config/scene";
import { SETTINGS_STORAGE } from "@/config/settings";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

import { SceneHost } from "./SceneHost";

let pathname = "/";
let webgl2 = true;

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/lib/webgl", () => ({
  canCreateWebGL2: () => webgl2,
  webgl2Supported: () => webgl2,
}));
const preloadSceneTextures = vi.hoisted(() => vi.fn());
vi.mock("./preloadTextures", () => ({ preloadSceneTextures }));
// The real loader would import the 3D chunk; here it is a marker.
vi.mock("./SceneLoader", () => ({
  SceneLoader: ({ view }: { view: string }) => (
    <div data-testid="scene-root" data-active={String(view !== "hidden")} data-view={view} />
  ),
}));

beforeEach(() => {
  preloadSceneTextures.mockClear();
  useNavigationStore.getState().reset();
  useRoomStore.getState().reset();
  pathname = "/";
  webgl2 = true;
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useSceneStore.getState().reset();
});

afterEach(() => {
  useSceneStore.getState().reset();
  window.localStorage.clear();
  resetSettingsStoreForTests();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

function saveMode(mode: "auto" | "simple" | "3d") {
  window.localStorage.setItem(
    SETTINGS_STORAGE.key,
    JSON.stringify({
      version: SETTINGS_STORAGE.version,
      settings: { quality: "auto", motion: "system", mode, hints: true },
    }),
  );
}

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

  it("shows the same canvas as the room on the interior page whose room is open", () => {
    const { rerender } = render(<SceneHost />);
    act(() => useSceneStore.getState().setStatus("ready"));
    const root = screen.getByTestId("scene-root");
    const container = root.parentElement;
    expect(root).toHaveAttribute("data-view", "square");

    pathname = "/cv";
    rerender(<SceneHost />);
    expect(root).toHaveAttribute("data-view", "hidden");

    act(() => useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "cv" }));

    expect(screen.getByTestId("scene-root")).toBe(root);
    expect(root).toHaveAttribute("data-view", "room");
    expect(container).toHaveAttribute("data-scene-view", "room");
    expect(container).toHaveAttribute("data-scene-active", "true");
    expect(container).not.toHaveAttribute("inert");
    expect(container).not.toHaveClass("invisible");
    // Still decorative: the room's toolbar and the page carry everything.
    expect(container).toHaveAttribute("aria-hidden", "true");
    // Nothing is loading: the loading screen's region stays empty.
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    act(() => useSceneStore.getState().setPaused(true));
    expect(container).toHaveAttribute("inert");
    act(() => useSceneStore.getState().setPaused(false));

    // The room of another house's page is not shown.
    pathname = "/hakkimda";
    rerender(<SceneHost />);
    expect(root).toHaveAttribute("data-view", "hidden");
    expect(container).toHaveClass("invisible");
  });

  it("loads the scene for a room that is asked for on a page opened directly", () => {
    pathname = "/cv";
    render(<SceneHost />);
    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();

    act(() => useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "cv" }));

    // The same decision as on the square: the scene starts loading, behind the loading screen.
    expect(useSceneStore.getState()).toMatchObject({ hasEnteredSquare: true, status: "loading" });
    expect(preloadSceneTextures).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("scene-root")).toHaveAttribute("data-view", "room");
    expect(screen.getByRole("status")).toHaveTextContent("Meydan yükleniyor");

    act(() => useSceneStore.getState().setStatus("ready"));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("gives up on a room load that hangs, like on the square", () => {
    vi.useFakeTimers();
    pathname = "/cv";
    render(<SceneHost />);
    act(() => useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "cv" }));

    act(() => vi.advanceTimersByTime(SCENE_LOAD_TIMEOUT_MS));

    expect(useSceneStore.getState().status).toBe("failed");
    vi.useRealTimers();
  });

  it("does not load the scene for a room without WebGL2: the room is closed again", () => {
    webgl2 = false;
    pathname = "/cv";
    render(<SceneHost />);

    act(() => useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "cv" }));

    expect(useRoomStore.getState().view).toBe("page");
    expect(useSceneStore.getState().hasEnteredSquare).toBe(false);
    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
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
    expect(screen.getByRole("region", { name: "3D meydan bu tarayıcıda açılamadı" })).toBeVisible();
    // The links are the always-present SquareMenu of the page, not part of the fallback.
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("explains the 2D fallback when the scene fails, and drops the canvas", () => {
    const { rerender } = render(<SceneHost />);
    expect(screen.getByTestId("scene-root")).toBeInTheDocument();

    act(() => useSceneStore.getState().setStatus("failed"));
    rerender(<SceneHost />);

    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "3D meydan bu tarayıcıda açılamadı" })).toBeVisible();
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
        screen.getByRole("region", { name: "3D meydan bu tarayıcıda açılamadı" }),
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

describe("SceneHost: first paint of the loading screen", () => {
  it("renders the loading screen in the very first output on '/', before any effect ran", () => {
    const html = renderToString(<SceneHost />);

    expect(html).toContain('data-testid="loading-overlay"');
    expect(html).toContain('data-shown="true"');
    expect(html).not.toContain("scene-root");
  });

  it("renders nothing on the server for an interior page", () => {
    pathname = "/cv";

    expect(renderToString(<SceneHost />)).not.toContain("loading-overlay");
  });
});

describe("SceneHost: simple mode", () => {
  it("never mounts the scene when the saved mode is simple, and says so neutrally", () => {
    saveMode("simple");

    render(<SceneHost />);

    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
    expect(useSceneStore.getState()).toMatchObject({
      status: "unsupported",
      simpleReason: "setting",
      hasEnteredSquare: false,
    });
    // SimpleMenu carries the explanation itself; the fixed failure notice is not shown.
    expect(screen.queryByTestId("scene-fallback")).not.toBeInTheDocument();
  });

  it("downloads no scene textures in simple mode, and starts them when the decision is 3D", () => {
    saveMode("simple");
    const { unmount } = render(<SceneHost />);
    expect(preloadSceneTextures).not.toHaveBeenCalled();
    act(() => useSettingsStore.getState().setMode("3d"));
    expect(preloadSceneTextures).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("starts simple by itself on a low-memory device", () => {
    vi.stubGlobal("navigator", { ...navigator, deviceMemory: 2 });

    render(<SceneHost />);

    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
    expect(useSceneStore.getState().simpleReason).toBe("device");
  });

  it("starts simple on the data saver", () => {
    vi.stubGlobal("navigator", { ...navigator, connection: { saveData: true } });

    render(<SceneHost />);

    expect(useSceneStore.getState().simpleReason).toBe("device");
  });

  it("'3d' overrides a weak device", () => {
    saveMode("3d");
    vi.stubGlobal("navigator", { ...navigator, deviceMemory: 1 });

    render(<SceneHost />);

    expect(screen.getByTestId("scene-root")).toBeInTheDocument();
    expect(useSceneStore.getState().simpleReason).toBeNull();
  });

  it("a missing WebGL2 is a failure, not simple mode (the failure text stays)", () => {
    webgl2 = false;

    render(<SceneHost />);

    expect(useSceneStore.getState().simpleReason).toBe("unsupported");
    expect(screen.getByTestId("scene-fallback")).toHaveAttribute("data-variant", "failed");
  });

  it("turning simple mode on keeps the running scene mounted, paused and hidden (no leaked context)", () => {
    render(<SceneHost />);
    act(() => useSceneStore.getState().setStatus("ready"));
    const root = screen.getByTestId("scene-root");

    act(() => useSettingsStore.getState().setMode("simple"));

    // The very same element, not a new one: a canvas that is unmounted leaks its WebGL context.
    expect(screen.getByTestId("scene-root")).toBe(root);
    expect(root).toHaveAttribute("data-active", "false");
    const container = root.parentElement;
    expect(container).toHaveAttribute("aria-hidden", "true");
    expect(container).toHaveAttribute("inert");
    expect(container?.className).toContain("invisible");
    expect(useSceneStore.getState()).toMatchObject({
      simpleReason: "setting",
      status: "unsupported",
      retained: true,
    });
  });

  it("cancels a walk in progress when simple mode is switched on", () => {
    render(<SceneHost />);
    act(() => useSceneStore.getState().setStatus("ready"));
    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));
    expect(useNavigationStore.getState().phase).toBe("moving");

    act(() => useSettingsStore.getState().setMode("simple"));

    expect(useNavigationStore.getState().phase).toBe("idle");
  });

  it("switching simple mode off again resumes the same scene without loading it anew", () => {
    render(<SceneHost />);
    act(() => useSceneStore.getState().setStatus("ready"));
    const root = screen.getByTestId("scene-root");
    act(() => useSettingsStore.getState().setMode("simple"));

    for (let round = 0; round < 3; round += 1) {
      act(() => useSettingsStore.getState().setMode("3d"));
      expect(screen.getByTestId("scene-root")).toBe(root);
      expect(root).toHaveAttribute("data-active", "true");
      expect(useSceneStore.getState()).toMatchObject({ status: "ready", simpleReason: null });
      act(() => useSettingsStore.getState().setMode("simple"));
      expect(screen.getByTestId("scene-root")).toBe(root);
      expect(root).toHaveAttribute("data-active", "false");
    }
  });

  it("makes the scene inert while a modal is open (the frame loop rests too)", () => {
    render(<SceneHost />);
    act(() => useSceneStore.getState().setStatus("ready"));
    const container = screen.getByTestId("scene-root").parentElement;
    expect(container).not.toHaveAttribute("inert");

    act(() => useSceneStore.getState().setPaused(true));
    expect(container).toHaveAttribute("inert");

    act(() => useSceneStore.getState().setPaused(false));
    expect(container).not.toHaveAttribute("inert");
  });

  it("turning it off again ('3D'yi aç') loads the scene", () => {
    saveMode("simple");
    render(<SceneHost />);
    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();

    act(() => useSettingsStore.getState().setMode("3d"));

    expect(screen.getByTestId("scene-root")).toBeInTheDocument();
    expect(useSceneStore.getState()).toMatchObject({ simpleReason: null, status: "loading" });
  });
});

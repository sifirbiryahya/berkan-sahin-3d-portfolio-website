import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOADING_STAGES, SCENE_LOAD_TIMEOUT_MS } from "@/config/scene";
import { SETTINGS_STORAGE } from "@/config/settings";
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
// The real loader would import the 3D chunk; here it is a marker.
vi.mock("./SceneLoader", () => ({
  SceneLoader: ({ active }: { active: boolean }) => (
    <div data-testid="scene-root" data-active={String(active)} />
  ),
}));

beforeEach(() => {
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

  it("turning simple mode on removes a running scene", () => {
    render(<SceneHost />);
    act(() => useSceneStore.getState().setStatus("ready"));
    expect(screen.getByTestId("scene-root")).toBeInTheDocument();

    act(() => useSettingsStore.getState().setMode("simple"));

    expect(screen.queryByTestId("scene-root")).not.toBeInTheDocument();
    expect(useSceneStore.getState().simpleReason).toBe("setting");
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

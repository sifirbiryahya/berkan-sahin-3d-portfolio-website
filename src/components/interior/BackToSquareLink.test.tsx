import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { BackToSquareLink } from "./BackToSquareLink";

const preload = vi.fn();
let webgl = true;
vi.mock("@/components/scene/SceneLoader", () => ({ preloadScene: () => preload() }));
vi.mock("@/lib/webgl", () => ({ webgl2Supported: () => webgl }));

function resetAll() {
  useNavigationStore.getState().reset();
  useSceneStore.getState().reset();
  preload.mockClear();
  webgl = true;
}

beforeEach(resetAll);
afterEach(resetAll);

function inside() {
  useNavigationStore.getState().dispatch({
    type: "ROUTE_CHANGED",
    pathname: "/cv",
    scene: "pending",
    atMs: 1000,
    reduced: false,
  });
}

function renderLink() {
  render(<BackToSquareLink className="x">Meydana Dön</BackToSquareLink>);
  return screen.getByRole("link", { name: "Meydana Dön" });
}

describe("BackToSquareLink", () => {
  it("is a real link to the square", () => {
    expect(renderLink()).toHaveAttribute("href", "/");
  });

  it("starts the exit and begins fetching the scene, instead of following the link", () => {
    inside();
    const link = renderLink();

    const followed = fireEvent.click(link);

    expect(followed).toBe(false);
    expect(preload).toHaveBeenCalledTimes(1);
    expect(useNavigationStore.getState()).toMatchObject({
      phase: "exiting",
      sequence: { kind: "exit", stage: "cover" },
    });
  });

  it("does that even when the scene was never loaded (a direct visit to the interior page)", () => {
    inside();
    expect(useSceneStore.getState().status).toBe("unloaded");

    fireEvent.click(renderLink());

    expect(useNavigationStore.getState().phase).toBe("exiting");
  });

  it("a second click while the exit runs does nothing, and does not navigate either", () => {
    inside();
    const link = renderLink();
    fireEvent.click(link);
    const running = useNavigationStore.getState();

    const followed = fireEvent.click(link);

    expect(followed).toBe(false);
    expect(preload).toHaveBeenCalledTimes(1);
    expect(useNavigationStore.getState()).toBe(running);
  });

  it("is a plain link with a modifier key (it opens in a new tab)", () => {
    inside();
    const link = renderLink();
    link.addEventListener("click", (event) => event.preventDefault());

    fireEvent.click(link, { ctrlKey: true });

    expect(preload).not.toHaveBeenCalled();
    expect(useNavigationStore.getState().phase).toBe("inside");
  });

  it("is a plain link when the browser has no WebGL2 (the 2D menu is all there is)", () => {
    inside();
    webgl = false;
    const link = renderLink();
    link.addEventListener("click", (event) => event.preventDefault());

    fireEvent.click(link);

    expect(preload).not.toHaveBeenCalled();
    expect(useNavigationStore.getState().phase).toBe("inside");
  });

  it("is a plain link when the scene already failed", () => {
    inside();
    act(() => useSceneStore.getState().setStatus("failed"));
    const link = renderLink();
    link.addEventListener("click", (event) => event.preventDefault());

    fireEvent.click(link);

    expect(useNavigationStore.getState().phase).toBe("inside");
  });
});

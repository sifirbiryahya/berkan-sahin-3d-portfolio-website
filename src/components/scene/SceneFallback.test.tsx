import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useSceneStore } from "@/store/scene";

import { SceneFallback } from "./SceneFallback";

beforeEach(() => useSceneStore.getState().reset());
afterEach(() => useSceneStore.getState().reset());

describe("SceneFallback", () => {
  it("says the scene could not be opened when there is no reason (a failure)", () => {
    render(<SceneFallback />);

    expect(
      screen.getByRole("heading", { name: "3D meydan bu tarayıcıda açılamadı" }),
    ).toBeVisible();
    expect(screen.getByTestId("scene-fallback")).toHaveAttribute("data-variant", "failed");
  });

  it("says it too when WebGL2 is missing", () => {
    useSceneStore.getState().setSimple("unsupported");

    render(<SceneFallback />);

    expect(screen.getByText(/açılamadı/)).toBeVisible();
  });

  it("is neutral when simple mode was chosen", () => {
    useSceneStore.getState().setSimple("setting");

    render(<SceneFallback />);

    expect(screen.getByRole("heading", { name: "Basit mod" })).toBeVisible();
    expect(screen.queryByText(/açılamadı/)).not.toBeInTheDocument();
    expect(screen.getByTestId("scene-fallback")).toHaveAttribute("data-variant", "simple");
  });

  it("is neutral and names the device when simple mode started by itself", () => {
    useSceneStore.getState().setSimple("device");

    render(<SceneFallback />);

    expect(screen.getByText(/cihazınıza ve bağlantınıza uygun/i)).toBeVisible();
    expect(screen.queryByText(/açılamadı/)).not.toBeInTheDocument();
  });

  it("is a fixed panel above the bar by default and in the page flow when inline", () => {
    const { container, rerender } = render(<SceneFallback />);
    expect(container.firstElementChild).toHaveClass("fixed");

    rerender(<SceneFallback inline />);
    expect(container.firstElementChild).not.toHaveClass("fixed");
    expect(container.firstElementChild?.tagName).toBe("SECTION");
  });
});

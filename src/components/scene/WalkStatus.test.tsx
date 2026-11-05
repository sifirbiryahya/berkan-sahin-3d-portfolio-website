import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { WalkStatus, walkStatusText } from "./WalkStatus";

function resetAll() {
  useNavigationStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetAll);
afterEach(resetAll);

describe("walkStatusText", () => {
  it("names the house while walking to it, and says how to stop", () => {
    expect(walkStatusText("moving", "CV")).toContain("CV");
    expect(walkStatusText("moving", "CV")).toContain("Esc");
  });

  it("speaks for a walk without a house and at the door, and is silent otherwise", () => {
    expect(walkStatusText("moving", undefined)).toContain("Esc");
    expect(walkStatusText("approachingDoor", "CV")).toContain("Kapı");
    for (const phase of ["idle", "entering", "inside", "exiting"]) {
      expect(walkStatusText(phase, "CV")).toBe("");
    }
  });
});

describe("WalkStatus", () => {
  it("is a polite live region that is empty until a walk starts", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    expect(screen.getByTestId("walk-status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByTestId("walk-status")).toHaveTextContent("");

    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));
    expect(screen.getByTestId("walk-status")).toHaveTextContent("CV");
  });

  it("stops the walk on Escape", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState()).toMatchObject({ phase: "idle", targetHouseId: null });
    expect(screen.getByTestId("walk-status")).toHaveTextContent("");
  });

  it("leaves Escape alone when nobody is walking", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    const before = useNavigationStore.getState();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState()).toBe(before);
  });
});

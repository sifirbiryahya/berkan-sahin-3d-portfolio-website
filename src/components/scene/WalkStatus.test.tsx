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
    for (const phase of ["idle", "inside"]) {
      expect(walkStatusText(phase, "CV")).toBe("");
    }
  });

  it("leaves the door transition to the announcer in the root layout (no double announcement)", () => {
    expect(walkStatusText("entering", "CV")).toBe("");
    expect(walkStatusText("exiting", "CV")).toBe("");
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

  it("offers a Vazgeç button for a walk to a house, which does the same as Escape", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();

    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));
    fireEvent.click(screen.getByRole("button", { name: /Vazgeç/ }));

    expect(useNavigationStore.getState().phase).toBe("idle");
    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();
  });

  it("keeps the keyboard on the page when the button it was on goes away", () => {
    const main = document.createElement("main");
    main.id = "icerik";
    main.tabIndex = -1;
    document.body.append(main);
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));

    screen.getByRole("button", { name: /Vazgeç/ }).focus();
    fireEvent.click(screen.getByRole("button", { name: /Vazgeç/ }));

    expect(main).toHaveFocus();
    main.remove();
  });

  it("has no Vazgeç button for a walk to the ground, but Escape still stops it", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "CLICK_GROUND" }));

    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(useNavigationStore.getState().phase).toBe("idle");
  });

  it("ignores Escape once the door sequence runs (it plays to the end)", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => {
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "NAV_CLICKED", houseId: "cv" });
      dispatch({ type: "ARRIVED" });
      dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });
    });
    expect(screen.getByTestId("walk-status")).toHaveTextContent("");
    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState().phase).toBe("entering");
  });

  it("leaves Escape alone when nobody is walking", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    const before = useNavigationStore.getState();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState()).toBe(before);
  });
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useNavigationStore } from "@/store/navigation";

import { EnteringOverlay } from "./EnteringOverlay";

function enter(houseId: "cv" | "about") {
  act(() => {
    const { dispatch } = useNavigationStore.getState();
    dispatch({ type: "NAV_CLICKED", houseId });
    dispatch({ type: "ARRIVED" });
    dispatch({ type: "DOOR_OPENED" });
  });
}

beforeEach(() => useNavigationStore.getState().reset());
afterEach(() => useNavigationStore.getState().reset());

describe("EnteringOverlay", () => {
  it("is not there while nobody is entering", () => {
    render(<EnteringOverlay />);
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("names the house and shows the target route once the character stands at the open door", () => {
    render(<EnteringOverlay />);
    enter("cv");

    const dialog = screen.getByRole("dialog", { name: /CV/ });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByTestId("entering-route")).toHaveTextContent("/cv");
    expect(screen.getByRole("link", { name: "Sayfaya git" })).toHaveAttribute("href", "/cv");
  });

  it("moves focus to the way in and steps back with the button, putting focus back", () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    render(<EnteringOverlay />);
    enter("about");

    expect(screen.getByRole("link", { name: "Sayfaya git" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(useNavigationStore.getState()).toMatchObject({ phase: "idle", targetHouseId: null });
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it("steps back on Escape", () => {
    render(<EnteringOverlay />);
    enter("cv");

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState().phase).toBe("idle");
  });

  it("keeps Tab inside the dialog", () => {
    render(<EnteringOverlay />);
    enter("cv");
    const go = screen.getByRole("link", { name: "Sayfaya git" });
    const cancel = screen.getByRole("button", { name: "Vazgeç" });

    go.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(cancel).toHaveFocus();

    fireEvent.keyDown(document, { key: "Tab" });
    expect(go).toHaveFocus();

    // Focus that strayed outside is pulled back in.
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(go).toHaveFocus();
  });
});

import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ROOM_TEXT } from "@/config/interiorRooms";

import { RoomLookOverlay } from "./RoomLookOverlay";

/** jsdom has no pointer lock: the locked element is faked and the change announced by hand. */
function setLocked(element: Element | null): void {
  Object.defineProperty(document, "pointerLockElement", { configurable: true, value: element });
  act(() => {
    document.dispatchEvent(new Event("pointerlockchange"));
  });
}

afterEach(() => setLocked(null));

describe("RoomLookOverlay", () => {
  it("draws nothing while the room takes no input, or on a touch screen", () => {
    const { container, rerender } = render(<RoomLookOverlay active={false} coarse={false} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<RoomLookOverlay active coarse />);
    expect(container).toBeEmptyDOMElement();
  });

  it("asks for a click while the mouse is free, with no crosshair", () => {
    const { container } = render(<RoomLookOverlay active coarse={false} />);

    expect(screen.getByText(ROOM_TEXT.lookPrompt)).toBeInTheDocument();
    expect(container.querySelector("[data-room-look]")).toHaveAttribute("data-room-look", "false");
    expect(container.querySelector("span.rounded-full.border")).toBeNull();
  });

  it("shows the crosshair and the Esc reminder once the canvas holds the mouse", () => {
    const { container } = render(<RoomLookOverlay active coarse={false} />);
    setLocked(document.createElement("canvas"));

    expect(screen.getByText(ROOM_TEXT.lockedPrompt)).toBeInTheDocument();
    expect(container.querySelector("[data-room-look]")).toHaveAttribute("data-room-look", "true");
    expect(container.querySelector("span.rounded-full.border")).not.toBeNull();
  });

  it("does not count a lock held by something other than a canvas", () => {
    render(<RoomLookOverlay active coarse={false} />);
    setLocked(document.createElement("div"));

    expect(screen.getByText(ROOM_TEXT.lookPrompt)).toBeInTheDocument();
  });

  it("is hidden from screen readers", () => {
    const { container } = render(<RoomLookOverlay active coarse={false} />);

    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });
});

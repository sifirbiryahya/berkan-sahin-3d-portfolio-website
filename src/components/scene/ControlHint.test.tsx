import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INTERACTION } from "@/config/interaction";
import { useInteractionStore } from "@/store/interaction";
import { useSceneStore } from "@/store/scene";

import { ControlHint } from "./ControlHint";

function mockPointer(coarse: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: coarse && query === INTERACTION.hint.coarsePointerQuery,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  mockPointer(false);
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
});

afterEach(() => {
  // Unmount first: resetting the stores below must not re-render a mounted hint without matchMedia.
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
});

describe("ControlHint", () => {
  it("shows nothing until the scene is ready", () => {
    render(<ControlHint />);
    expect(screen.queryByTestId("control-hint")).toBeNull();
  });

  it("says 'Sağ tık → Hedef seç' with a mouse, as real text", () => {
    useSceneStore.getState().setStatus("ready");
    render(<ControlHint />);

    const hint = screen.getByTestId("control-hint");
    expect(hint).toHaveTextContent("Sağ tık → Hedef seç");
    expect(hint).toHaveAttribute("data-visible", "true");
  });

  it("says 'Dokun → Hedef seç' on a touch screen", () => {
    mockPointer(true);
    useSceneStore.getState().setStatus("ready");
    render(<ControlHint />);

    expect(screen.getByTestId("control-hint")).toHaveTextContent("Dokun → Hedef seç");
  });

  it("stays for ten seconds, then fades", () => {
    useSceneStore.getState().setStatus("ready");
    render(<ControlHint />);

    act(() => void vi.advanceTimersByTime(INTERACTION.hint.visibleMs - 1));
    expect(screen.getByTestId("control-hint")).toHaveAttribute("data-visible", "true");

    act(() => void vi.advanceTimersByTime(1));
    const hint = screen.getByTestId("control-hint");
    expect(hint).toHaveAttribute("data-visible", "false");
    expect(hint).toHaveAttribute("aria-hidden", "true");
  });

  it("fades at the first walk command, long before ten seconds are up", () => {
    useSceneStore.getState().setStatus("ready");
    render(<ControlHint />);

    act(() => useInteractionStore.getState().dismissHint());

    expect(screen.getByTestId("control-hint")).toHaveAttribute("data-visible", "false");
  });
});

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INTERACTION } from "@/config/interaction";
import { useBarMenuStore } from "@/store/barMenu";
import { useInteractionStore } from "@/store/interaction";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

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
  resetSettingsStoreForTests();
});

afterEach(() => {
  // Unmount first: resetting the stores below must not re-render a mounted hint without matchMedia.
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
  resetSettingsStoreForTests();
  window.localStorage.clear();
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

  it("is never shown when 'Kontrol ipuçları' is switched off in the settings", () => {
    useSceneStore.getState().setStatus("ready");
    useSettingsStore.getState().setHints(false);
    render(<ControlHint />);

    expect(screen.queryByTestId("control-hint")).toBeNull();
  });

  it("appears again when the setting is switched back on", () => {
    useSceneStore.getState().setStatus("ready");
    useSettingsStore.getState().setHints(false);
    render(<ControlHint />);

    act(() => useSettingsStore.getState().setHints(true));

    expect(screen.getByTestId("control-hint")).toHaveAttribute("data-visible", "true");
  });

  it("sits above the bottom bar and the safe area, not at a fixed offset", () => {
    useSceneStore.getState().setStatus("ready");
    render(<ControlHint />);

    expect(screen.getByTestId("control-hint").parentElement?.className).toContain(
      "bottom-[calc(var(--square-bar-offset)+0.5rem)]",
    );
  });
});

describe("ControlHint and the districts list", () => {
  it("goes while the list is open, which would lie over it", () => {
    useSceneStore.getState().setStatus("ready");
    render(<ControlHint />);

    act(() => useBarMenuStore.getState().setDistrictListOpen(true));
    expect(screen.getByTestId("control-hint")).toHaveAttribute("data-visible", "false");

    act(() => useBarMenuStore.getState().reset());
    expect(screen.getByTestId("control-hint")).toHaveAttribute("data-visible", "true");
  });
});

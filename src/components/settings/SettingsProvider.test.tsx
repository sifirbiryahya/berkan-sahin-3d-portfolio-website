import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MOTION_ATTRIBUTE, SETTINGS_STORAGE } from "@/config/settings";
import { useMotionPreference } from "@/lib/useMotionPreference";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

import { SettingsProvider } from "./SettingsProvider";

type Listener = () => void;

/** A controllable prefers-reduced-motion media query. */
function stubOsMotion(initial: boolean) {
  let reduce = initial;
  const listeners = new Set<Listener>();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      get matches() {
        return reduce;
      },
      addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
      removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
    })),
  );
  return {
    set(next: boolean) {
      reduce = next;
      for (const listener of listeners) listener();
    },
  };
}

beforeEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  document.documentElement.removeAttribute(MOTION_ATTRIBUTE.name);
});

afterEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute(MOTION_ATTRIBUTE.name);
});

describe("useMotionPreference", () => {
  it("follows the operating system while the setting is 'system'", () => {
    const os = stubOsMotion(false);
    const { result } = renderHook(() => useMotionPreference());
    expect(result.current).toBe(false);

    act(() => os.set(true));
    expect(result.current).toBe(true);

    act(() => os.set(false));
    expect(result.current).toBe(false);
  });

  it("is true when the setting is 'reduce', whatever the operating system says", () => {
    stubOsMotion(false);
    const { result } = renderHook(() => useMotionPreference());

    act(() => useSettingsStore.getState().setMotion("reduce"));

    expect(result.current).toBe(true);
  });

  it("is false and does not throw where matchMedia does not exist", () => {
    vi.stubGlobal("matchMedia", undefined);

    const { result } = renderHook(() => useMotionPreference());

    expect(result.current).toBe(false);
  });
});

describe("SettingsProvider", () => {
  it("renders its children", () => {
    stubOsMotion(false);

    render(
      <SettingsProvider>
        <p>içerik</p>
      </SettingsProvider>,
    );

    expect(screen.getByText("içerik")).toBeInTheDocument();
  });

  it("loads the saved settings once, in an effect", () => {
    stubOsMotion(false);
    window.localStorage.setItem(
      SETTINGS_STORAGE.key,
      JSON.stringify({
        version: SETTINGS_STORAGE.version,
        settings: { quality: "low", motion: "system", mode: "auto", hints: false },
      }),
    );
    expect(useSettingsStore.getState().hydrated).toBe(false);

    render(<SettingsProvider>x</SettingsProvider>);

    expect(useSettingsStore.getState()).toMatchObject({
      hydrated: true,
      quality: "low",
      hints: false,
    });
  });

  it("puts data-motion='reduce' on <html> while the setting is on, and removes it after", () => {
    stubOsMotion(false);
    render(<SettingsProvider>x</SettingsProvider>);
    const root = document.documentElement;
    expect(root).not.toHaveAttribute(MOTION_ATTRIBUTE.name);

    act(() => useSettingsStore.getState().setMotion("reduce"));
    expect(root).toHaveAttribute(MOTION_ATTRIBUTE.name, "reduce");

    act(() => useSettingsStore.getState().setMotion("system"));
    expect(root).not.toHaveAttribute(MOTION_ATTRIBUTE.name);
  });

  it("also sets it when only the operating system asks", () => {
    const os = stubOsMotion(true);
    render(<SettingsProvider>x</SettingsProvider>);
    expect(document.documentElement).toHaveAttribute(MOTION_ATTRIBUTE.name, "reduce");

    act(() => os.set(false));
    expect(document.documentElement).not.toHaveAttribute(MOTION_ATTRIBUTE.name);
  });

  it("applies the saved 'reduce' setting after hydration", () => {
    stubOsMotion(false);
    window.localStorage.setItem(
      SETTINGS_STORAGE.key,
      JSON.stringify({
        version: SETTINGS_STORAGE.version,
        settings: { quality: "auto", motion: "reduce", mode: "auto", hints: true },
      }),
    );

    render(<SettingsProvider>x</SettingsProvider>);

    expect(document.documentElement).toHaveAttribute(MOTION_ATTRIBUTE.name, "reduce");
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MUSIC } from "@/config/audio";

import { DEFAULT_SETTINGS, SETTINGS_STORAGE } from "@/config/settings";
import { prefersReducedMotion } from "@/lib/reducedMotion";

import { currentSettings, resetSettingsStoreForTests, useSettingsStore } from "./settings";

function stored(): unknown {
  const raw = window.localStorage.getItem(SETTINGS_STORAGE.key);
  return raw === null ? null : JSON.parse(raw);
}

function save(settings: Record<string, unknown>): void {
  window.localStorage.setItem(
    SETTINGS_STORAGE.key,
    JSON.stringify({ version: SETTINGS_STORAGE.version, settings }),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
});

afterEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("settings store", () => {
  it("starts on the defaults and is not hydrated (the server render and the first render agree)", () => {
    expect(useSettingsStore.getState()).toMatchObject({ ...DEFAULT_SETTINGS, hydrated: false });
  });

  it("has the music on, at its default volume, by default (docs/adr/0018)", () => {
    expect(Object.keys(DEFAULT_SETTINGS).sort()).toEqual([
      "hints",
      "letterKeys",
      "mode",
      "motion",
      "music",
      "musicVolume",
      "quality",
      "timeOfDay",
    ]);
    expect(DEFAULT_SETTINGS.music).toBe(true);
    expect(DEFAULT_SETTINGS.musicVolume).toBe(MUSIC.defaultVolume);
  });

  it("turns the music off and sets its volume, kept whole and in range, and saves both", () => {
    useSettingsStore.getState().setMusic(false);
    useSettingsStore.getState().setMusicVolume(72.4);
    expect(useSettingsStore.getState()).toMatchObject({ music: false, musicVolume: 72 });
    expect(stored()).toMatchObject({ settings: { music: false, musicVolume: 72 } });

    useSettingsStore.getState().setMusicVolume(500);
    expect(useSettingsStore.getState().musicVolume).toBe(MUSIC.maxVolume);
    useSettingsStore.getState().setMusicVolume(-3);
    expect(useSettingsStore.getState().musicVolume).toBe(MUSIC.minVolume);
  });

  it("hydrate() loads the saved values once", () => {
    save({ quality: "low", motion: "reduce", mode: "simple", hints: false });

    useSettingsStore.getState().hydrate();

    expect(useSettingsStore.getState()).toMatchObject({
      quality: "low",
      motion: "reduce",
      mode: "simple",
      hints: false,
      hydrated: true,
    });
  });

  it("hydrate() does not read again once hydrated", () => {
    useSettingsStore.getState().hydrate();
    save({ quality: "high", motion: "system", mode: "auto", hints: true });

    useSettingsStore.getState().hydrate();

    expect(useSettingsStore.getState().quality).toBe("auto");
  });

  it("hydrate() with corrupted storage gives the defaults", () => {
    window.localStorage.setItem(SETTINGS_STORAGE.key, "not json");

    useSettingsStore.getState().hydrate();

    expect(useSettingsStore.getState()).toMatchObject({ ...DEFAULT_SETTINGS, hydrated: true });
  });

  it("setQuality changes the value and saves it", () => {
    useSettingsStore.getState().setQuality("high");

    expect(useSettingsStore.getState().quality).toBe("high");
    expect(stored()).toEqual({
      version: SETTINGS_STORAGE.version,
      settings: { ...DEFAULT_SETTINGS, quality: "high" },
    });
  });

  it("setMotion, setMode and setHints change their value and save it", () => {
    const { setMotion, setMode, setHints } = useSettingsStore.getState();

    setMotion("reduce");
    setMode("3d");
    setHints(false);

    expect(useSettingsStore.getState()).toMatchObject({
      motion: "reduce",
      mode: "3d",
      hints: false,
    });
    expect(stored()).toEqual({
      version: SETTINGS_STORAGE.version,
      settings: {
        quality: "auto",
        motion: "reduce",
        mode: "3d",
        hints: false,
        letterKeys: true,
        timeOfDay: "auto",
        music: true,
        musicVolume: MUSIC.defaultVolume,
      },
    });
  });

  it("setLetterKeys turns the walking letters off and saves it (WCAG 2.1.4, docs/adr/0019)", () => {
    expect(DEFAULT_SETTINGS.letterKeys).toBe(true);
    useSettingsStore.getState().setLetterKeys(false);
    expect(useSettingsStore.getState().letterKeys).toBe(false);
    expect(stored()).toMatchObject({ settings: { letterKeys: false } });
  });

  it("a change before hydration does not wipe the other saved values", () => {
    save({ quality: "low", motion: "system", mode: "auto", hints: true });

    useSettingsStore.getState().setHints(false);

    expect(stored()).toEqual({
      version: SETTINGS_STORAGE.version,
      settings: {
        quality: "low",
        motion: "system",
        mode: "auto",
        hints: false,
        letterKeys: true,
        timeOfDay: "auto",
        music: true,
        musicVolume: MUSIC.defaultVolume,
      },
    });
  });

  it("keeps working for the visit when storage refuses to write", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });

    useSettingsStore.getState().setMode("simple");

    expect(useSettingsStore.getState().mode).toBe("simple");
  });

  it("reset() returns to the defaults", () => {
    useSettingsStore.getState().setQuality("high");

    useSettingsStore.getState().reset();

    expect(useSettingsStore.getState()).toMatchObject({ ...DEFAULT_SETTINGS, hydrated: true });
  });
});

describe("currentSettings", () => {
  it("reads storage before hydration, without touching the store", () => {
    save({ quality: "auto", motion: "reduce", mode: "auto", hints: true });

    expect(currentSettings().motion).toBe("reduce");
    expect(useSettingsStore.getState().hydrated).toBe(false);
  });

  it("follows the store once hydrated", () => {
    useSettingsStore.getState().hydrate();
    useSettingsStore.getState().setMotion("reduce");

    expect(currentSettings().motion).toBe("reduce");
  });
});

describe("prefersReducedMotion (not a component)", () => {
  function stubOs(reduce: boolean) {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: reduce })),
    );
  }

  it("is the operating system's answer while the setting is 'system'", () => {
    stubOs(false);
    expect(prefersReducedMotion()).toBe(false);
    stubOs(true);
    expect(prefersReducedMotion()).toBe(true);
  });

  it("is true whatever the operating system says once the setting is 'reduce'", () => {
    stubOs(false);
    useSettingsStore.getState().setMotion("reduce");

    expect(prefersReducedMotion()).toBe(true);
  });

  it("sees a saved setting before the store hydrated", () => {
    stubOs(false);
    save({ quality: "auto", motion: "reduce", mode: "auto", hints: true });

    expect(prefersReducedMotion()).toBe(true);
  });

  it("is false where matchMedia does not exist", () => {
    vi.stubGlobal("matchMedia", undefined);

    expect(prefersReducedMotion()).toBe(false);
  });
});

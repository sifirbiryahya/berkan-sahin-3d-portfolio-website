import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MUSIC_TEXT } from "@/config/audio";

/** A site built without the music file (docs/adr/0018): the flag is read once, by a fresh module. */
async function loadWith(missing: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_MUSIC_MISSING", missing);
  const [{ MusicPlayer }, { MusicToggle }, { useSettingsStore }] = await Promise.all([
    import("./MusicPlayer"),
    import("./MusicToggle"),
    import("@/store/settings"),
  ]);
  return { MusicPlayer, MusicToggle, useSettingsStore };
}

const makeAudio = vi.fn();

beforeEach(() => {
  makeAudio.mockClear();
  vi.stubGlobal(
    "Audio",
    class {
      constructor() {
        makeAudio();
      }
      addEventListener() {}
      removeAttribute() {}
      load() {}
      pause() {}
      play() {
        return Promise.resolve();
      }
    },
  );
  Object.defineProperty(navigator, "userActivation", {
    configurable: true,
    value: { hasBeenActive: true },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "userActivation");
});

describe("the music's file", () => {
  it("offers no switch and asks for nothing when the build had no file", async () => {
    const { MusicPlayer, MusicToggle, useSettingsStore } = await loadWith("true");
    render(
      <>
        <MusicPlayer />
        <MusicToggle />
      </>,
    );
    act(() => useSettingsStore.getState().hydrate());
    expect(screen.queryByRole("button")).toBeNull();
    expect(makeAudio).not.toHaveBeenCalled();
  });

  it("offers the switch and plays when it had one", async () => {
    const { MusicPlayer, MusicToggle, useSettingsStore } = await loadWith("false");
    render(
      <>
        <MusicPlayer />
        <MusicToggle />
      </>,
    );
    act(() => useSettingsStore.getState().hydrate());
    expect(screen.getByRole("button", { name: MUSIC_TEXT.mute })).toBeVisible();
    expect(makeAudio).toHaveBeenCalled();
  });
});

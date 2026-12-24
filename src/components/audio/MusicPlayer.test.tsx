import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MUSIC } from "@/config/audio";
import { useMusicStore } from "@/store/music";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

import { MusicPlayer } from "./MusicPlayer";

/** Every audio element the player makes, with its play and pause counted. */
const made: { play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; src: string }[] = [];

class FakeAudio {
  src = "";
  loop = false;
  preload = "";
  volume = 1;
  paused = true;
  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  addEventListener = vi.fn();
  removeAttribute = vi.fn();
  load = vi.fn();

  constructor() {
    made.push(this);
  }
}

function setActivation(hasBeenActive: boolean): void {
  Object.defineProperty(navigator, "userActivation", {
    configurable: true,
    value: { hasBeenActive },
  });
}

beforeEach(() => {
  made.length = 0;
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useMusicStore.setState({ duckedBy: [], unavailable: false, fixedVolume: false });
  vi.stubGlobal("Audio", FakeAudio);
  // jsdom has no user activation: the visitor has already clicked, unless a test says otherwise.
  setActivation(true);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "userActivation");
  resetSettingsStoreForTests();
});

describe("MusicPlayer", () => {
  it("waits for the saved settings, then plays the site's track", async () => {
    render(<MusicPlayer />);
    expect(made).toHaveLength(0);

    await act(async () => {
      useSettingsStore.getState().hydrate();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(made).toHaveLength(1);
    expect(made[0]?.src).toBe(MUSIC.src);
    expect(made[0]?.play).toHaveBeenCalled();
  });

  it("makes no audio before the visitor's first gesture", async () => {
    setActivation(false);
    render(<MusicPlayer />);
    await act(async () => {
      useSettingsStore.getState().hydrate();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(made).toHaveLength(0);

    setActivation(true);
    await act(async () => {
      document.body.click();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(made).toHaveLength(1);
  });

  it("never starts for a visitor who turned it off", async () => {
    useSettingsStore.getState().setMusic(false);
    resetSettingsStoreForTests();
    render(<MusicPlayer />);

    await act(async () => {
      useSettingsStore.getState().hydrate();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(made).toHaveLength(0);
  });

  it("rests while something ducks it (a post's video) and comes back after", async () => {
    render(<MusicPlayer />);
    await act(async () => {
      useSettingsStore.getState().hydrate();
      await vi.advanceTimersByTimeAsync(MUSIC.fadeInMs);
    });
    const audio = made[0];

    await act(async () => {
      useMusicStore.getState().duck("video");
      await vi.advanceTimersByTimeAsync(MUSIC.fadeOutMs);
    });
    expect(audio?.pause).toHaveBeenCalled();

    await act(async () => {
      useMusicStore.getState().unduck("video");
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(audio?.play).toHaveBeenCalledTimes(2);
  });
});

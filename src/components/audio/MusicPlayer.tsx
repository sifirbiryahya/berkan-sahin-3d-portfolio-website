"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import {
  pageHeldByOthers,
  SETTINGS_INERT_HOLDER,
  subscribePageInert,
} from "@/components/scene/pageInert";

import { MUSIC, MUSIC_MISSING, MUSIC_SWITCH_ATTRIBUTE } from "@/config/audio";
import { musicDucked, useMusicStore } from "@/store/music";
import { useSettingsStore } from "@/store/settings";

import { createMusicController, type MusicController } from "./musicController";

/** The tab is in view (the music rests while it is not). */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

/**
 * The page is out of reach behind the loading screen or the door transition (not behind the
 * settings dialog, which holds the music's own controls). Music must not start then: its switch
 * could not be reached to stop it (WCAG 1.4.2), and the scene's download comes first.
 */
function usePageBlocked(): boolean {
  return useSyncExternalStore(
    subscribePageInert,
    () => pageHeldByOthers(SETTINGS_INERT_HOLDER),
    () => true,
  );
}

/**
 * The site's background music (docs/adr/0018). Mounted once in the root layout, so it plays on
 * across every page and the square. It draws nothing: the controls are the quick toggle and the
 * settings panel. It waits for the saved settings (a visitor who turned it off never hears it
 * start), waits for the page to be free (`usePageBlocked`) and for the visitor's first gesture
 * (nothing is downloaded before it), then plays at the chosen volume, and
 * rests while a post's video plays or the tab is hidden. A site built without the file never tries.
 */
export function MusicPlayer() {
  const hydrated = useSettingsStore((state) => state.hydrated);
  const music = useSettingsStore((state) => state.music);
  const musicVolume = useSettingsStore((state) => state.musicVolume);
  const ducked = useMusicStore(musicDucked);
  const visible = usePageVisible();
  const blocked = usePageBlocked();
  const controller = useRef<MusicController | null>(null);

  // Declared first, so it exists before the wish below is first applied.
  useEffect(() => {
    if (MUSIC_MISSING) return undefined;
    const created = createMusicController({
      createAudio: () => new Audio(),
      gestures: document,
      ignoreGesture: (event) =>
        event?.target instanceof Element &&
        event.target.closest(`[${MUSIC_SWITCH_ATTRIBUTE}]`) !== null,
      // Not in every browser (the DOM types say otherwise).
      hasBeenActive: () =>
        "userActivation" in navigator ? navigator.userActivation?.hasBeenActive : undefined,
      onStatus: (status) => useMusicStore.getState().setStatus(status),
    });
    controller.current = created;
    return () => {
      created.dispose();
      controller.current = null;
    };
  }, []);

  useEffect(() => {
    controller.current?.update({
      playing: hydrated && music && !ducked && visible && !blocked,
      volume: musicVolume / MUSIC.maxVolume,
    });
  }, [hydrated, music, musicVolume, ducked, visible, blocked]);

  return null;
}

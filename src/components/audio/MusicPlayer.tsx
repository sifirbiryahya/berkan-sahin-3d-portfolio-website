"use client";

import { useEffect, useRef, useState } from "react";

import { MUSIC } from "@/config/audio";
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
 * The site's background music (docs/adr/0018). Mounted once in the root layout, so it plays on
 * across every page and the square. It draws nothing: the controls are the quick toggle and the
 * settings panel. It waits for the saved settings (a visitor who turned it off never hears it
 * start), then plays at the chosen volume, rests while a post's video plays or the tab is hidden.
 */
export function MusicPlayer() {
  const hydrated = useSettingsStore((state) => state.hydrated);
  const music = useSettingsStore((state) => state.music);
  const musicVolume = useSettingsStore((state) => state.musicVolume);
  const ducked = useMusicStore(musicDucked);
  const visible = usePageVisible();
  const controller = useRef<MusicController | null>(null);

  // Declared first, so it exists before the wish below is first applied.
  useEffect(() => {
    const created = createMusicController({
      createAudio: () => new Audio(),
      gestures: document,
    });
    controller.current = created;
    return () => {
      created.dispose();
      controller.current = null;
    };
  }, []);

  useEffect(() => {
    controller.current?.update({
      playing: hydrated && music && !ducked && visible,
      volume: musicVolume / MUSIC.maxVolume,
    });
  }, [hydrated, music, musicVolume, ducked, visible]);

  return null;
}

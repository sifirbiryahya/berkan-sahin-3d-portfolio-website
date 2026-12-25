"use client";

import { IconButton } from "@/components/ui/IconButton";
import { Volume2, VolumeX } from "@/components/ui/icons";
import { MUSIC_SWITCH_ATTRIBUTE, MUSIC_TEXT } from "@/config/audio";
import { useMusicStore } from "@/store/music";
import { useSettingsStore } from "@/store/settings";

/**
 * The quick music switch next to the settings button (docs/adr/0018): music that starts by itself
 * must be easy to stop (WCAG 1.4.2). Its name says what a press does ("Müziği kapat" / "Müziği
 * aç"), so it carries no pressed state; the icon shows the sound on or off. Where the music cannot
 * play (its file is missing) it is not offered: a switch for silence would mislead.
 */
export function MusicToggle() {
  const music = useSettingsStore((state) => state.music);
  const unavailable = useMusicStore((state) => state.unavailable);
  if (unavailable) return null;
  return (
    <IconButton
      icon={music ? Volume2 : VolumeX}
      label={music ? MUSIC_TEXT.mute : MUSIC_TEXT.unmute}
      {...{ [MUSIC_SWITCH_ATTRIBUTE]: "" }}
      onClick={() => useSettingsStore.getState().setMusic(!music)}
    />
  );
}

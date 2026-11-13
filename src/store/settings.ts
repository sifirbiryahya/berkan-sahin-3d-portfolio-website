import { create } from "zustand";

import { MUSIC } from "@/config/audio";
import {
  DEFAULT_SETTINGS,
  type ModeSetting,
  type MotionSetting,
  type QualitySetting,
  type SettingsValues,
} from "@/config/settings";
import type { TimeOfDaySetting } from "@/config/timeOfDay";
import { loadSettings, saveSettings } from "@/lib/settingsStorage";

/**
 * The visitor's settings (stage 9). The store is a module singleton shared by the DOM layer and the
 * 3D layer; read the values with a selector, e.g. `useSettingsStore((s) => s.quality)`.
 *
 * Server-safe by construction: the first render (the server HTML and its hydration) always sees
 * the defaults. The saved values are read once on the client, by `hydrate()` (the SettingsProvider
 * calls it from an effect), and only then is `hydrated` true. Code that must know the saved value
 * before that (a click handler, a layout effect) uses `currentSettings()`.
 */
export interface SettingsState extends SettingsValues {
  /** The saved values have been read (they are what the fields hold from now on). */
  hydrated: boolean;
}

export interface SettingsActions {
  /** Reads the saved settings, once. Safe to call again and from several places. */
  hydrate: () => void;
  setQuality: (quality: QualitySetting) => void;
  setMotion: (motion: MotionSetting) => void;
  setMode: (mode: ModeSetting) => void;
  setHints: (hints: boolean) => void;
  setLetterKeys: (letterKeys: boolean) => void;
  setTimeOfDay: (timeOfDay: TimeOfDaySetting) => void;
  setMusic: (music: boolean) => void;
  /** Kept a whole percentage within `MUSIC`'s range. */
  setMusicVolume: (musicVolume: number) => void;
  /** Back to the defaults (and saved so). */
  reset: () => void;
}

const INITIAL_STATE: SettingsState = { ...DEFAULT_SETTINGS, hydrated: false };

function valuesOf(state: SettingsValues): SettingsValues {
  return {
    quality: state.quality,
    motion: state.motion,
    mode: state.mode,
    hints: state.hints,
    letterKeys: state.letterKeys,
    timeOfDay: state.timeOfDay,
    music: state.music,
    musicVolume: state.musicVolume,
  };
}

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return MUSIC.defaultVolume;
  return Math.min(MUSIC.maxVolume, Math.max(MUSIC.minVolume, Math.round(volume)));
}

export const useSettingsStore = create<SettingsState & SettingsActions>()((set, get) => {
  /** A change is applied and saved; saving that fails (private mode) leaves it for this visit. */
  const change = (patch: Partial<SettingsValues>) => {
    get().hydrate();
    set(patch);
    saveSettings(valuesOf(get()));
  };

  return {
    ...INITIAL_STATE,
    hydrate: () => {
      if (get().hydrated) return;
      set({ ...loadSettings(), hydrated: true });
    },
    setQuality: (quality) => change({ quality }),
    setMotion: (motion) => change({ motion }),
    setMode: (mode) => change({ mode }),
    setHints: (hints) => change({ hints }),
    setLetterKeys: (letterKeys) => change({ letterKeys }),
    setTimeOfDay: (timeOfDay) => change({ timeOfDay }),
    setMusic: (music) => change({ music }),
    setMusicVolume: (musicVolume) => change({ musicVolume: clampVolume(musicVolume) }),
    reset: () => {
      set({ ...DEFAULT_SETTINGS, hydrated: true });
      saveSettings({ ...DEFAULT_SETTINGS });
    },
  };
});

/**
 * The settings as they are right now, including before `hydrate()` ran (then read straight from
 * storage, without touching the store, so it is safe to call while rendering and from any effect).
 */
export function currentSettings(): SettingsValues {
  const state = useSettingsStore.getState();
  return state.hydrated ? valuesOf(state) : loadSettings();
}

/** For tests: the store as if the page had just loaded. */
export function resetSettingsStoreForTests(): void {
  useSettingsStore.setState({ ...INITIAL_STATE });
}

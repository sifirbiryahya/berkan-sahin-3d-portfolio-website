import { z } from "@/lib/zod";

import { MUSIC } from "@/config/audio";
import {
  DEFAULT_SETTINGS,
  MODE_SETTING_VALUES,
  MOTION_SETTING_VALUES,
  QUALITY_SETTING_VALUES,
  SETTINGS_STORAGE,
  type SettingsValues,
} from "@/config/settings";
import { TIME_OF_DAY_SETTING_VALUES } from "@/config/timeOfDay";

/** The part of `Storage` this module uses (so tests can pass a fake). */
export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

/**
 * The stored value is untrusted (any script on the origin, an older release, the visitor with the
 * dev tools can write it): it is parsed, not cast. Each field falls back to its default on its own,
 * so one bad value does not throw the rest away; a payload that is not an object of the right
 * version is ignored as a whole.
 */
const settingsSchema = z.object({
  quality: z.enum(QUALITY_SETTING_VALUES).catch(DEFAULT_SETTINGS.quality),
  motion: z.enum(MOTION_SETTING_VALUES).catch(DEFAULT_SETTINGS.motion),
  mode: z.enum(MODE_SETTING_VALUES).catch(DEFAULT_SETTINGS.mode),
  hints: z.boolean().catch(DEFAULT_SETTINGS.hints),
  letterKeys: z.boolean().catch(DEFAULT_SETTINGS.letterKeys),
  timeOfDay: z.enum(TIME_OF_DAY_SETTING_VALUES).catch(DEFAULT_SETTINGS.timeOfDay),
  music: z.boolean().catch(DEFAULT_SETTINGS.music),
  musicVolume: z
    .number()
    .int()
    .min(MUSIC.minVolume)
    .max(MUSIC.maxVolume)
    .catch(DEFAULT_SETTINGS.musicVolume),
});

const envelopeSchema = z.object({
  version: z.literal(SETTINGS_STORAGE.version),
  settings: settingsSchema,
});

/** Turns a stored string into settings; anything unusable gives the defaults. Never throws. */
export function parseStoredSettings(raw: string | null): SettingsValues {
  if (raw === null) return { ...DEFAULT_SETTINGS };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  const parsed = envelopeSchema.safeParse(json);
  return parsed.success ? parsed.data.settings : { ...DEFAULT_SETTINGS };
}

export function serializeSettings(values: SettingsValues): string {
  return JSON.stringify({ version: SETTINGS_STORAGE.version, settings: values });
}

/**
 * The browser's localStorage, or null where it is missing or refuses (private mode, blocked site
 * data, the server). Even reading the `localStorage` property can throw.
 */
export function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Reads the saved settings; the defaults when nothing usable is saved or storage is unavailable. */
export function loadSettings(storage: StorageLike | null = browserStorage()): SettingsValues {
  if (storage === null) return { ...DEFAULT_SETTINGS };
  try {
    return parseStoredSettings(storage.getItem(SETTINGS_STORAGE.key));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Saves the settings. Returns false when storage refused (the setting then lasts for this visit only). */
export function saveSettings(
  values: SettingsValues,
  storage: StorageLike | null = browserStorage(),
): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(SETTINGS_STORAGE.key, serializeSettings(values));
    return true;
  } catch {
    return false;
  }
}

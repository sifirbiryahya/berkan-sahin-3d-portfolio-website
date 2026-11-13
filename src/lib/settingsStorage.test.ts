// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_SETTINGS, SETTINGS_STORAGE, type SettingsValues } from "@/config/settings";

import {
  loadSettings,
  parseStoredSettings,
  saveSettings,
  serializeSettings,
  type StorageLike,
} from "./settingsStorage";

const CHOSEN: SettingsValues = {
  quality: "high",
  motion: "reduce",
  mode: "simple",
  hints: false,
  letterKeys: false,
  timeOfDay: "night",
  music: false,
  musicVolume: 65,
};

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe("parseStoredSettings", () => {
  it("returns the defaults when nothing is saved", () => {
    expect(parseStoredSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("round-trips what serializeSettings wrote", () => {
    expect(parseStoredSettings(serializeSettings(CHOSEN))).toEqual(CHOSEN);
  });

  it("returns a copy, never the shared defaults object", () => {
    expect(parseStoredSettings(null)).not.toBe(DEFAULT_SETTINGS);
  });

  it.each([
    ["not JSON", "{oops"],
    ["a string", '"hello"'],
    ["a number", "42"],
    ["null", "null"],
    ["an array", "[]"],
    ["an empty object", "{}"],
    ["an old version", JSON.stringify({ version: 0, settings: CHOSEN })],
    ["a future version", JSON.stringify({ version: 99, settings: CHOSEN })],
    ["a missing settings object", JSON.stringify({ version: SETTINGS_STORAGE.version })],
    [
      "settings that are not an object",
      JSON.stringify({ version: SETTINGS_STORAGE.version, settings: "x" }),
    ],
  ])("falls back to the defaults for %s", (_name, raw) => {
    expect(parseStoredSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it("falls back per field: one bad value does not throw the good ones away", () => {
    const raw = JSON.stringify({
      version: SETTINGS_STORAGE.version,
      settings: { quality: "ultra", motion: "reduce", mode: 3, hints: "yes" },
    });

    expect(parseStoredSettings(raw)).toEqual({ ...DEFAULT_SETTINGS, motion: "reduce" });
  });

  it("uses the default of a field that is missing (a release that added a field)", () => {
    const raw = JSON.stringify({
      version: SETTINGS_STORAGE.version,
      settings: { quality: "low" },
    });

    expect(parseStoredSettings(raw)).toEqual({ ...DEFAULT_SETTINGS, quality: "low" });
  });

  it("drops unknown extra fields (and prototype pollution attempts)", () => {
    const raw =
      '{"version":1,"settings":{"quality":"low","__proto__":{"polluted":true},"extra":1}}';

    const parsed = parseStoredSettings(raw);

    expect(parsed).toEqual({ ...DEFAULT_SETTINGS, quality: "low" });
    expect(Object.keys(parsed).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});

describe("the music settings (docs/adr/0018)", () => {
  const wrap = (settings: Record<string, unknown>) =>
    JSON.stringify({ version: SETTINGS_STORAGE.version, settings });

  it("gives an older payload without them the defaults: music on, the default volume", () => {
    const parsed = parseStoredSettings(wrap({ quality: "low" }));

    expect(parsed.music).toBe(true);
    expect(parsed.musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
  });

  it.each([[-1], [101], [42.5], ["40"], [null]])(
    "falls back to the default volume for %j, keeping the rest",
    (musicVolume) => {
      const parsed = parseStoredSettings(wrap({ quality: "low", music: false, musicVolume }));

      expect(parsed).toMatchObject({
        quality: "low",
        music: false,
        musicVolume: DEFAULT_SETTINGS.musicVolume,
      });
    },
  );
});

describe("loadSettings and saveSettings", () => {
  it("saves under the versioned key and loads the same values back", () => {
    const storage = memoryStorage();

    expect(saveSettings(CHOSEN, storage)).toBe(true);

    expect(Object.keys(storage.data)).toEqual([SETTINGS_STORAGE.key]);
    expect(SETTINGS_STORAGE.key).toContain("settings");
    expect(loadSettings(storage)).toEqual(CHOSEN);
  });

  it("loads the defaults from an empty or corrupted storage", () => {
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStorage({ [SETTINGS_STORAGE.key]: "}{" }))).toEqual(DEFAULT_SETTINGS);
  });

  it("works when storage is unavailable (null): defaults in, nothing saved, no throw", () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings(CHOSEN, null)).toBe(false);
  });

  it("survives a storage that throws on read (private mode, blocked site data)", () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
      setItem: vi.fn(),
    };

    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
  });

  it("reports a write that fails (quota, private mode) instead of throwing", () => {
    const full: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    };

    expect(saveSettings(CHOSEN, full)).toBe(false);
  });
});

describe("the browser's localStorage", () => {
  it("is used by default and tolerates the property itself throwing", () => {
    window.localStorage.clear();
    expect(saveSettings(CHOSEN)).toBe(true);
    expect(loadSettings()).toEqual(CHOSEN);

    const getter = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    try {
      expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
      expect(saveSettings(CHOSEN)).toBe(false);
    } finally {
      getter.mockRestore();
      window.localStorage.clear();
    }
  });
});
